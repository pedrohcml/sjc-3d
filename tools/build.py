import shapely.ops
"""Gera web/data/ (terreno, máscara, chunks de prédios+ruas, textura do chão, barreiras) a partir de data/raw."""
import json, glob, math, hashlib, shutil, time, sys, pathlib
import numpy as np, duckdb
from numpy.lib.stride_tricks import sliding_window_view as swv
import shapely, shapely.affinity, shapely.ops
from shapely.geometry import Polygon
from PIL import Image, ImageDraw, ImageFilter
from common import ROOT, RAW, to_xz, to_lonlat, geoms, Raster, dem_mosaic

OUT = ROOT / "web" / "data"
CH, CELL = 500, 10            # chunk (m), célula do terreno (m)
T0 = time.time()
log = lambda *a: print(f"[{time.time() - T0:6.1f}s]", *a, flush=True)
if sys.platform == "win32":                   # prioridade abaixo do normal (herdada pelos processos paralelos): o PC segue usável
    import ctypes; ctypes.windll.kernel32.SetPriorityClass(ctypes.windll.kernel32.GetCurrentProcess(), 0x4000)

# Recorte urbano desenhado à mão (lon, lat), depois cortado pelo limite municipal.
# Exclui fundão da Norte (Freitas, Buquirinha, SFX). Ver data/diag_density.png.
URBAN = json.loads((ROOT / "tools" / "urban_area.json").read_text(encoding="utf-8"))

proj = lambda g: shapely.transform(g, lambda c: np.column_stack(to_xz(c[:, 0], c[:, 1])))
h01 = lambda s: int(hashlib.md5(s.encode()).hexdigest()[:8], 16) / 2**32
largest = lambda g: max(getattr(g, "geoms", [g]), key=lambda p: p.area)

RETOMA = "--ruas" in sys.argv
REUSO = """
import pickle
_cx = pickle.loads((RAW / "cache_extras.pkl").read_bytes()); _H0, _ex = _cx[:2]
if len(_cx) > 2:
    STY = _cx[2]
else:                                         # cache antigo sem estilos de letreiro: roda signs.py à parte uma vez
    _real = chunks; chunks = {}
    exec(open(ROOT / "tools/signs.py", encoding="utf-8").read())
    chunks = _real
    (RAW / "cache_extras.pkl").write_bytes(pickle.dumps((_H0, _ex, STY), protocol=5))
_Hn = H; H = (_Hn - _H0).astype(np.float32); _dh = ground; _D = lambda x, z: _dh(x, z)
def _dlt(x, z):
    return ground(x, z)
for _k, (_sg, _t, _w) in _ex.items():
    _ck = chunks.setdefault(_k, {"b": [], "r": []})
    if _sg:
        _a = np.array([[q[0], q[2]] for q in _sg]); _d = _dlt(_a[:, 0], _a[:, 1])
        for q, dd in zip(_sg, _d):
            q[1] = round(q[1] + float(dd), 2)
        _ck["sg"] = _sg
    if _t:
        _T = np.array(_t, float).reshape(-1, 5); _T[:, 1] += _dlt(_T[:, 0], _T[:, 2]); _ck["t"] = np.round(_T, 1).ravel().tolist()
    for _b in _w or []:
        _b[1] = round(_b[1] + float(_dlt(_b[5][0], _b[5][1])), 1); _ck["b"].append(_b)
H = _Hn
log("retomada: placas, muros e árvores reaproveitados (cota pelo novo terreno)")
"""
if RETOMA:                                    # pula tudo até o ponto de retomada: só define funções, imports e lambdas
    import ast, pickle
    _src = open(__file__, encoding="utf-8").read()
    _i0 = _src.index("# ---------------------------------------------------------------- " + "área")
    _i1 = _src.index("# ---------------------------------------------------------------- " + "ponto de retomada")
    _mod = ast.parse(_src[_i0:_i1])
    _mod.body = [n for n in _mod.body if isinstance(n, (ast.FunctionDef, ast.Import, ast.ImportFrom)) or
                 (isinstance(n, ast.Assign) and isinstance(n.value, ast.Lambda))]
    _t0 = T0
    for _k, _v in pickle.loads((RAW / "cache_ruas.pkl").read_bytes()).items():
        _v = pickle.loads(_v)
        if isinstance(_v, pathlib.PurePath) and ROOT.name in _v.parts:      # projeto mudou de pasta: re-enraiza
            _v = ROOT.joinpath(*_v.parts[_v.parts.index(ROOT.name) + 1:])
        globals()[_k] = _v
    exec(compile(_mod, "build.py", "exec"))
    T0 = _t0
    for _k, _v in list(globals().items()):                  # STRtree não sai do pickle com o índice: refaz
        if isinstance(_v, shapely.STRtree):
            globals()[_k] = shapely.STRtree(_v.geometries)
    log("retomado do ponto salvo")
    _src = _src[_i1:]; _src = _src[_src.index("\n") + 1:]
    _a = _src.index('exec(open(ROOT / "tools/signs.py"'); _b = _src.index("# ---------------------------------------------------------------- " + "calçadas contínuas")
    _src = _src[:_a] + REUSO + _src[_b:]
    exec(compile(_src, "build.py", "exec"))
    sys.exit()

# ---------------------------------------------------------------- área
sjc = geoms(f"select geometry from '{RAW}/divisions.parquet' where names.primary='São José dos Campos' and subtype='locality'")[0][0]
area_ll = largest(Polygon(URBAN).intersection(sjc))
AREA = proj(area_ll)
shapely.prepare(area_ll); shapely.prepare(AREA)
W, S, E, N = area_ll.bounds
x0, z0, x1, z1 = AREA.bounds
GX0, GZ0 = math.floor((x0 - 600) / CH) * CH, math.floor((z0 - 600) / CH) * CH
GX1, GZ1 = math.ceil((x1 + 600) / CH) * CH, math.ceil((z1 + 600) / CH) * CH
NX, NZ = (GX1 - GX0) // CELL + 1, (GZ1 - GZ0) // CELL + 1
log("área km²", round(AREA.area / 1e6, 1), "grade", NX, NZ)

# ---------------------------------------------------------------- relevo
dem = dem_mosaic()
loc = dem.crop(W - 0.05, S - 0.05, E + 0.05, N + 0.05)
win = lambda a, k: swv(np.pad(a, k // 2, mode="edge"), (k, k))
# Copernicus é DSM (inclui prédios e árvores): abertura morfológica de 150 m ≈ DTM.
dtm = win(win(loc.a, 5).min(axis=(2, 3)), 5).max(axis=(2, 3))
dtm = win(win(dtm, 3).mean(axis=(2, 3)), 3).mean(axis=(2, 3))
DTM = Raster(dtm, loc.lon0, loc.lat0, loc.dx, loc.dy)
NDSM = Raster(loc.a - dtm, loc.lon0, loc.lat0, loc.dx, loc.dy)
GHSL = Raster.tif(glob.glob(str(RAW / "ghsl" / "*.tif"))[0]).crop(W - 0.01, S - 0.01, E + 0.01, N + 0.01)

xs, zs = GX0 + np.arange(NX) * CELL, GZ0 + np.arange(NZ) * CELL
X, Z = np.meshgrid(xs, zs)
H = DTM.sample(*to_lonlat(X, Z)).astype(np.float32)
HMIN = float(math.floor(H.min()))
MASK = shapely.contains_xy(AREA, X, Z).astype(np.uint8)
log("terreno", H.min(), H.max())


def ground(x, z):
    """Bilinear na mesma grade que o cliente usa: prédios/ruas batem com o terreno."""
    fx = np.clip((np.asarray(x) - GX0) / CELL, 0, NX - 1.001)
    fz = np.clip((np.asarray(z) - GZ0) / CELL, 0, NZ - 1.001)
    i, j = fx.astype(int), fz.astype(int)
    u, v = fx - i, fz - j
    return (H[j, i] * (1 - u) + H[j, i + 1] * u) * (1 - v) + (H[j + 1, i] * (1 - u) + H[j + 1, i + 1] * u) * v


# horizonte: raio 40 km, 200 m
FR, FC = 40000, 200
fx = np.arange(-FR, FR + 1, FC)
FX, FZ = np.meshgrid(fx, fx)
FH = dem.sample(*to_lonlat(FX, FZ)).astype(np.float32)
FMIN = float(math.floor(FH.min()))

chunks = {}
chunk = lambda x, z: chunks.setdefault(f"{int((x - GX0) // CH)}_{int((z - GZ0) // CH)}", {"b": [], "r": []})
r1 = lambda v: round(float(v), 1)

# ---------------------------------------------------------------- prédios
KIND = {"house": 0, "apartments": 1, "commercial": 2, "industrial": 3, "shed": 4, "civic": 5}
CLS2KIND = {"house": "house", "detached": "house", "semidetached_house": "house", "terrace": "house",
            "apartments": "apartments", "residential": "apartments", "retail": "commercial",
            "commercial": "commercial", "office": "commercial", "supermarket": "commercial",
            "industrial": "industrial", "warehouse": "industrial", "roof": "shed", "garage": "shed",
            "shed": "shed", "school": "civic", "hospital": "civic", "church": "civic", "university": "civic",
            "college": "civic", "public": "civic", "civic": "civic", "government": "civic"}
SUB2KIND = {"residential": "house", "commercial": "commercial", "industrial": "industrial", "outbuilding": "shed",
            "education": "civic", "medical": "civic", "religious": "civic", "civic": "civic", "service": "industrial"}

# marcos modelados à mão: limpam os prédios automáticos dentro do retângulo "clear" [largura(x local), profundidade(z local)]
LANDMARKS = json.loads((ROOT / "tools" / "landmarks.json").read_text(encoding="utf-8"))
clears = []
for lm in LANDMARKS:
    lx, lz = to_xz(lm["lon"], lm["lat"])
    lm["x"], lm["z"] = float(lx), float(lz)
    w, d = lm["clear"]
    # "facing" = rumo da fachada (0=N, 90=L). Modelo local olha para +z (sul) -> rotY = 180° - facing
    lm["rotY"] = math.radians(180 - lm.get("facing", 180))
    clears.append(shapely.affinity.rotate(shapely.box(lx - w / 2, lz - d / 2, lx + w / 2, lz + d / 2), lm.get("facing", 180) - 180, origin=(lx, lz)))
CLEAR = shapely.union_all(clears) if clears else Polygon()
shapely.prepare(CLEAR)

RCLS = ["motorway", "trunk", "primary", "secondary", "tertiary", "residential", "unclassified", "living_street",
        "service", "pedestrian", "footway", "cycleway", "path", "track", "steps", "unknown", "rail"]
RW = dict(motorway=11, trunk=10, primary=10, secondary=9, tertiary=8, residential=7, unclassified=6, living_street=5,
          service=4, pedestrian=4, footway=2, cycleway=2.5, path=2, track=3, steps=2, unknown=5, rail=3.2)
DRIVE = set(RCLS[:9]) | {"unknown"}

# ---------------------------------------------------------------- modo rápido: python build.py --rapido
# Refaz só o que vem de signs.py (muros/portões do overrides.json, letreiros, placas, _sem_letreiro) em segundos,
# reaproveitando os chunks já gerados e o cache salvo pela última compilação completa.
# Mudança em prédio (andares, cor, tipo, abaixo...) ou em ruas/terreno ainda pede a compilação completa.
CACHE = RAW / "cache_rapido.pkl"
if "--rapido" in sys.argv:
    import pickle
    meta = json.loads((OUT / "meta.json").read_text(encoding="utf-8"))
    H = (np.fromfile(OUT / "height.bin", "<u2").astype(np.float32) * meta["hscale"] + meta["hmin"]).reshape(NZ, NX)
    BLD, RL = pickle.loads(CACHE.read_bytes())
    AREA_BUF = AREA.buffer(150); shapely.prepare(AREA_BUF)
    for f in (OUT / "chunks").glob("*.json"):
        v = json.loads(f.read_text(encoding="utf-8"))
        v.pop("sg", None)
        v["b"] = [b for b in v["b"] if b[0] < 8]                  # muros/grades (8, 9) saem e voltam de signs.py
        chunks[f.stem] = v
    import lotes, recuo; log("vazios entre comércios fechados", lotes.junta(chunks, BLD), "árvores fora", recuo.poda(chunks))
    import estac; log("estacionamentos", estac.aplica(chunks, H, meta, BLD))
    np.round((H - meta["hmin"]) / meta["hscale"]).clip(0, 65535).astype("<u2").tofile(OUT / "height.bin")
    exec(open(ROOT / "tools/signs.py", encoding="utf-8").read())
    import livra; log("livra", livra.aplica(chunks))
    for k, v in chunks.items():
        (OUT / "chunks" / f"{k}.json").write_text(json.dumps(v, separators=(",", ":")), encoding="utf-8")
    meta["sty"] = STY                                          # cores dos letreiros: os índices mudam junto
    (OUT / "meta.json").write_text(json.dumps(meta, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    log("modo rápido ok", len(chunks), "chunks")
    sys.exit()

# ---------------------------------------------------------------- terraplenagem das ruas
# O DTM (abertura de 150 m + grade de 10 m) vira rampa nas bordas de várzea: a rua herdava a inclinação lateral.
# Dentro do leito + calçada o chão fica na cota do eixo (suavizada ao longo da rua); depois mistura em 12 m.
SW_EXTRA, FEATHER = 4.5, 12.0
samp = []
RLINE = []                                    # eixo, meia largura e classe: calçadas das árvores de rua
RSURF = []                                    # leito das ruas (sem pontes/túneis): prédios não podem invadir
for g, cls, widths, flags in geoms(f"""select geometry, class, width_rules, road_flags from '{RAW}/segments.parquet'
        where subtype = 'road' and bbox.xmin < {E + .01} and bbox.xmax > {W - .01} and bbox.ymin < {N + .01} and bbox.ymax > {S - .01}"""):
    cls = cls if cls in RW else "unknown"
    if cls not in DRIVE and cls != "pedestrian":
        continue
    if any("is_bridge" in f["values"] or "is_tunnel" in f["values"] for f in flags or []):
        continue
    line = proj(g)
    pts = np.array(line.segmentize(5.0).coords)
    hc = ground(pts[:, 0], pts[:, 1])
    if len(hc) >= 5:                                         # média móvel de ~20 m ao longo do eixo
        k = np.ones(5) / 5
        hc = np.convolve(np.pad(hc, 2, mode="edge"), k, mode="valid")
    hw = (widths[0]["value"] if widths and widths[0]["value"] else RW[cls]) / 2 + SW_EXTRA
    samp.append(np.column_stack([pts, hc, np.full(len(pts), hw)]))
    RSURF.append(line.buffer(hw - SW_EXTRA, cap_style="flat"))
    RLINE.append((line, hw - SW_EXTRA, cls))
samp = np.concatenate(samp)
RSTREE = shapely.STRtree(RSURF)
BD = np.full(H.shape, np.inf, np.float32); BH = np.zeros(H.shape, np.float32); BR = np.zeros(H.shape, np.float32)
off = np.arange(-3, 4)
oi, oj = [a.ravel() for a in np.meshgrid(off, off)]
for b in range(0, len(samp), 200_000):
    sb = samp[b:b + 200_000]
    ci = np.rint((sb[:, 0] - GX0) / CELL).astype(int)[:, None] + oi
    cj = np.rint((sb[:, 1] - GZ0) / CELL).astype(int)[:, None] + oj
    ok = (ci >= 0) & (ci < NX) & (cj >= 0) & (cj < NZ)
    d = np.hypot(GX0 + ci * CELL - sb[:, 0:1], GZ0 + cj * CELL - sb[:, 1:2])
    ok &= d < (sb[:, 3:4] + FEATHER)
    ci, cj, d = ci[ok], cj[ok], d[ok]
    hh = np.broadcast_to(sb[:, 2:3], ok.shape)[ok]; rr = np.broadcast_to(sb[:, 3:4], ok.shape)[ok]
    o = np.argsort(-d)                                       # menor distância escreve por último
    ci, cj, d, hh, rr = ci[o], cj[o], d[o], hh[o], rr[o]
    better = d < BD[cj, ci]
    BD[cj[better], ci[better]] = d[better]; BH[cj[better], ci[better]] = hh[better]; BR[cj[better], ci[better]] = rr[better]
t = np.clip((BD - BR) / FEATHER, 0, 1)
ROADLOCK = BD <= BR + 1.0                                    # nós do leito: platôs de prédio não mexem
H = np.where(np.isfinite(BD), BH * (1 - t) + H * t, H).astype(np.float32)
log("terraplenagem: nós no leito", int(ROADLOCK.sum()))

BLD = []                                      # (polígono xz, base, altura, nome, override) para letreiros
PADS = []                                     # (contorno, base): platô nivelado sob cada prédio
rows = geoms(f"""select geometry, id, height, num_floors, class, subtype, names.primary from '{RAW}/buildings.parquet'
    where bbox.xmin < {E} and bbox.xmax > {W} and bbox.ymin < {N} and bbox.ymax > {S}""")
stats = {"total": 0, "osm_h": 0, "ndsm": 0}
OVR = {k: v for k, v in json.loads((ROOT / "tools/overrides.json").read_text(encoding="utf-8")).items() if k[0] != "_"}
TERREO = {"loja": 1, "vidro": 2, "garagem": 3, "pilotis": 4}   # térreo/fachada -> centena do seed (shader)
PT2KIND = {"casa": "house", "apto": "apartments", "comercio": "commercial", "industria": "industrial", "edicula": "shed", "institucional": "civic"}
for g, bid, height, floors, cls, sub, bname in rows:
    c = g.representative_point()
    if not area_ll.contains(c):
        continue
    p = largest(proj(g)).simplify(0.3)
    hit = RSTREE.query(p, predicate="intersects")
    if len(hit):                                             # recorta o que invade o leito da rua
        a0 = p.area
        p = p.difference(shapely.union_all([RSURF[i] for i in hit]))
        if p.is_empty or p.area < 0.4 * a0:
            stats["na_rua"] = stats.get("na_rua", 0) + 1
            continue
        p = largest(p).simplify(0.3)
    a = p.area
    if a < 12 or p.geom_type != "Polygon":
        continue
    cx, cz = to_xz(c.x, c.y)
    if CLEAR.contains(shapely.Point(cx, cz)):
        continue
    rnd = h01(bid)
    G = float(GHSL.sample(c.x, c.y))
    obb = p.minimum_rotated_rectangle
    rect = a / max(obb.area, 1)
    kind = CLS2KIND.get(cls) or SUB2KIND.get(sub)
    if not kind:
        kind = ("shed" if a < 40 else "house" if a < 250 else
                ("apartments" if G >= 8 else "commercial") if a < 1500 else
                ("industrial" if G < 9 else "apartments"))
    if height:
        h = height; stats["osm_h"] += 1
    elif floors:
        h = floors * 3 + 1; stats["osm_h"] += 1
    elif kind == "shed":
        h = 2.8
    elif kind == "house":
        h = 6.2 if rnd < np.clip((G - 4) / 8, 0.05, 0.5) else 3.2   # sobrado vs térrea
    elif kind == "industrial":
        h = float(np.clip(math.sqrt(a) / 6, 6, 14))
    else:
        h = max(4.0, G * 1.0)
        # torres: o DSM de 30 m enxerga prédios altos; usa quando muito acima do estimado
        if a >= 250 and rect > 0.6:
            vx, vy = np.array(g.exterior.coords if g.geom_type == "Polygon" else largest(g).exterior.coords).T
            nd = float(max(NDSM.sample(vx, vy).max(), NDSM.sample(c.x, c.y)))
            if nd > 12 and nd > h:
                h = min(nd * 1.15, 110.0); stats["ndsm"] += 1
                kind = "apartments"
        h = round(h / 3) * 3 + 1
    ov = OVR.get(bid[:8])
    if ov:
        kind = PT2KIND[ov.get("kind", "casa")]
        h = ov["floors"] * 3 + 1
        rnd = ov.get("seed", rnd * 100) / 100 + 1e-6
    hip = kind == "house" and rect > 0.85 and a < 400 and h < 7
    ring = np.array((obb if hip else p).exterior.coords)[:-1]
    if Polygon(ring).exterior.is_ccw:            # padroniza horário (visto de cima, z=sul)
        ring = ring[::-1]
    near = RSTREE.query_nearest(Polygon(ring), max_distance=20)
    if len(near):                                            # na rua: térreo no nível da calçada, corta o morro atrás
        fp = shapely.ops.nearest_points(Polygon(ring), RSURF[int(near[0])])[0]
        base = float(ground(fp.x, fp.y)) - 0.3
    else:
        base = float(np.median(np.append(ground(ring[:, 0], ring[:, 1]), ground(cx, cz)))) - 0.3
        far = RSTREE.query_nearest(Polygon(ring), max_distance=60, return_distance=True)
        if len(far[0]):                                      # lote no alto junto à via: desce até 3 m (sem barranco a pique)
            fp = shapely.ops.nearest_points(Polygon(ring), RSURF[int(far[0][0])])[1]
            cap = float(ground(fp.x, fp.y)) + 0.45 * max(0.0, float(far[1][0]) - 25)
            if base > cap:
                base = max(base - 3.0, cap); stats["rebaixado"] = stats.get("rebaixado", 0) + 1
    base -= (ov or {}).get("abaixo", 0)               # lote abaixo da rua (atrás de muro de arrimo)
    rec = ([KIND[kind], r1(base), r1(h), int(hip), int(rnd * 100) + 100 * TERREO.get((ov or {}).get("terreo"), 0), [r1(v) for v in ring.ravel()]]
                           + ([int(ov["color"], 16)] if ov and "color" in ov else []))
    chunk(cx, cz)["b"].append(rec)
    PADS.append((Polygon(ring), base, rec, "abaixo" in (ov or {})))
    stats["total"] += 1
    BLD.append((Polygon(ring), base, h, bname, ov))
log("prédios", stats)
PH = np.full(H.shape, np.inf, np.float32)
for poly, base, *_ in PADS:
    q = poly.buffer(CELL)                                   # todas as células sob o prédio
    x0_, z0_, x1_, z1_ = q.bounds
    i0, i1 = max(0, int((x0_ - GX0) // CELL)), min(NX - 1, int((x1_ - GX0) // CELL) + 1)
    j0, j1 = max(0, int((z0_ - GZ0) // CELL)), min(NZ - 1, int((z1_ - GZ0) // CELL) + 1)
    if i1 < i0 or j1 < j0:
        continue
    sub = shapely.contains_xy(q, X[j0:j1 + 1, i0:i1 + 1], Z[j0:j1 + 1, i0:i1 + 1])
    win_ = PH[j0:j1 + 1, i0:i1 + 1]
    win_[sub] = np.minimum(win_[sub], base + 0.3)            # sobreposição: o mais baixo (ninguém enterrado; paredes descem 3 m)
pad = np.isfinite(PH) & ~ROADLOCK
H[pad] = PH[pad]
log("platôs de prédio: nós", int(pad.sum()))
# o que o platô não alcança (nós travados por rua vizinha mais alta): sobe a base até sair da terra,
# sem passar do que a fundação de 3 m cobre do lado mais baixo
nup = 0
for i, (poly, base, rec, low) in enumerate(PADS):
    if low:
        continue
    r = np.array(poly.exterior.coords)
    seg = np.concatenate([np.linspace(r[k], r[k + 1], 6) for k in range(len(r) - 1)])
    g = ground(seg[:, 0], seg[:, 1])
    if g.max() > base + 1.2:
        nb = float(g.max()) - 0.8
        fund = min(15.0, nb - float(g.min()) + 0.5)          # encosta íngreme: fundação mais funda que os 3 m padrão
        if nb > base:
            rec[1] = r1(nb); BLD[i] = (BLD[i][0], nb) + BLD[i][2:]; nup += 1
            if fund > 3:
                rec += [None] * (7 - len(rec)) + [r1(fund)]
log("prédios erguidos para sair da terra", nup)

# ---------------------------------------------------------------- ruas e trilhos
names, name_ix = [], {}
AREA_BUF = AREA.buffer(150)
shapely.prepare(AREA_BUF)
barriers = []
rows = geoms(f"""select geometry, subtype, class, road_flags, width_rules, names.primary, access_restrictions, speed_limits, connectors from '{RAW}/segments.parquet'
    where subtype in ('road','rail') and bbox.xmin < {E + .01} and bbox.xmax > {W - .01} and bbox.ymin < {N + .01} and bbox.ymax > {S - .01}""")
for _v in json.loads((ROOT / "tools/vias.json").read_text(encoding="utf-8")):      # via que falta no mapa, vista no Street View: {"nova": classe, "linha": [[lat, lon], ...]}
    if "nova" in _v:
        rows.append((shapely.LineString([(q_[1], q_[0]) for q_ in _v["linha"]]), "road", _v["nova"], None, [{"value": _v["largura"]}], None, None, None, []))
def prof(line, cls):
    """eixo a cada 4 m e cota suave: a grade de 10 m interpolada dá quebras de rampa a cada célula (sensação de buraco).
    média móvel ponderada de ~24 m ao longo do eixo; pontas ficam presas para casar com a rua vizinha"""
    pts = np.array(line.segmentize(4.0).coords)
    y = ground(pts[:, 0], pts[:, 1]) + (0.3 if cls in DRIVE else 0.35)
    if len(y) >= 4:
        kw = np.array([1, 2, 3, 4, 3, 2, 1], float); kw /= kw.sum()
        ys = np.convolve(np.pad(y, 3, mode="reflect", reflect_type="odd"), kw, mode="valid")
        y = np.concatenate([[y[0]], ys[1:-1], [y[-1]]])
    return pts, y

# junções niveladas: onde duas pistas se tocam, a menor segue a cota da maior (rampa de 25 m ao longo da menor).
# desnível > 3,5 m fica (viaduto/passagem em nível diferente).
_J = []
for ri, (g, sub, cls, flags, widths, *_r) in enumerate(rows):
    if sub != "road" or cls not in DRIVE or any(set(f["values"]) & {"is_bridge", "is_tunnel", "is_covered"} for f in flags or []):
        continue
    line = proj(g)
    if not AREA_BUF.intersects(line):
        continue
    pts, y = prof(line, cls)
    w = (widths[0]["value"] if widths and widths[0]["value"] else RW[cls])
    s_ = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(pts, axis=0).T))])
    _J.append(np.column_stack([pts, y, s_, np.full(len(y), w / 2), np.full(len(y), ri), np.full(len(y), RCLS.index(cls)), np.full(len(y), line.length)]))
_J = np.concatenate(_J)                                   # x z y s hw ri rank comprimento
_a, _b = shapely.STRtree(shapely.points(_J[:, 0], _J[:, 1])).query(shapely.points(_J[:, 0], _J[:, 1]), predicate="dwithin", distance=6.0)
_d = np.hypot(_J[_a, 0] - _J[_b, 0], _J[_a, 1] - _J[_b, 1])
_minor = (_J[_a, 6] > _J[_b, 6]) | ((_J[_a, 6] == _J[_b, 6]) & ((_J[_a, 7] < _J[_b, 7]) | ((_J[_a, 7] == _J[_b, 7]) & (_J[_a, 5] > _J[_b, 5]))))
_m = (_J[_a, 5] != _J[_b, 5]) & (_d < np.maximum(_J[_a, 4], _J[_b, 4])) & _minor
_a, _b, _d = _a[_m], _b[_m], _d[_m]
# da mais importante para a menor: cada rua segue a cota JÁ AJUSTADA das maiores que toca
Y = _J[:, 2].copy()
_ord = np.lexsort((_J[:, 5], -_J[:, 7], _J[:, 6]))
_ruas = list(dict.fromkeys(_J[_ord, 5].astype(int)))
_pr = {}
for k in np.argsort(_J[_a, 5], kind="stable"):
    _pr.setdefault(int(_J[_a[k], 5]), []).append(k)
_kw = np.array([1, 2, 3, 4, 3, 2, 1], float); _kw /= _kw.sum()
ADJ = {}
for ri in _ruas:
    if ri not in _pr:
        continue
    ks = np.array(_pr[ri]); a_, b_, d_ = _a[ks], _b[ks], _d[ks]
    o = np.lexsort((d_, a_)); a_, b_ = a_[o], b_[o]; f = np.r_[True, a_[1:] != a_[:-1]]; a_, b_ = a_[f], b_[f]
    dc = Y[b_] - Y[a_]; ok = np.abs(dc) <= 3.5
    if not ok.any():
        continue
    a_, dc = a_[ok], dc[ok]
    rows_i = np.nonzero(_J[:, 5] == ri)[0]; s_ = _J[rows_i, 3]
    o = np.argsort(_J[a_, 3]); sc, dc = _J[a_[o], 3], dc[o]
    j = np.clip(np.searchsorted(sc, s_), 1, len(sc)) if len(sc) > 1 else np.ones(len(s_), int)
    adj = np.zeros(len(s_))
    for q, sv in enumerate(s_):
        lo = sc[sc <= sv]; hi = sc[sc >= sv]
        if len(lo) and len(hi) and hi[0] - lo[-1] <= 50:          # entre dois contatos próximos: interpola
            adj[q] = np.interp(sv, sc, dc)
        else:                                                    # longe: rampa de 25 m a partir do contato mais perto
            n_ = np.abs(sc - sv).argmin(); adj[q] = dc[n_] * max(0.0, 1 - abs(sc[n_] - sv) / 25)
    if len(adj) >= 4:
        for _ in range(2):
            adj = np.convolve(np.pad(adj, 3, mode="edge"), _kw, mode="valid")
    ADJ[ri] = adj; Y[rows_i] += adj
log("junções niveladas: ruas ajustadas", len(ADJ), "pontos em contato", len(_a))

# ---------------------------------------------------------------- ponto de retomada: python build.py --ruas
# a compilação completa salva aqui tudo o que veio antes (relevo, prédios, terraplenagem, junções niveladas);
# --ruas recomeça deste ponto (pontes, terreno sob ruas, placas, árvores, calçadas, textura) e economiza ~4 min.
CKPT = RAW / "cache_ruas.pkl"
if not RETOMA:
    import pickle, types
    _st = {}
    for _k, _v in list(globals().items()):
        if _k.startswith("_") or isinstance(_v, (types.ModuleType, types.FunctionType, type)) or _k in ("RETOMA", "T0", "REUSO"):
            continue
        try:
            _st[_k] = pickle.dumps(_v, protocol=5)
        except Exception as _e:
            log("retomada: não salva", _k, type(_e).__name__)
    CKPT.write_bytes(pickle.dumps(_st, protocol=5)); del _st
    log("ponto de retomada salvo")
# marcos: a área "clear" vale também na retomada (prédios vêm do ponto salvo)
_cl = []
LANDMARKS = json.loads((ROOT / "tools" / "landmarks.json").read_text(encoding="utf-8"))   # relido: marco novo vale na retomada
for lm in LANDMARKS:
    lx, lz = to_xz(lm["lon"], lm["lat"]); w, d = lm["clear"]
    lm["x"], lm["z"], lm["rotY"] = float(lx), float(lz), math.radians(180 - lm.get("facing", 180))
    _cl.append(shapely.affinity.rotate(shapely.box(lx - w / 2, lz - d / 2, lx + w / 2, lz + d / 2), lm.get("facing", 180) - 180, origin=(lx, lz)))
_cl = shapely.union_all(_cl); shapely.prepare(_cl); _nc = 0
for v in chunks.values():
    _n0 = len(v["b"])
    v["b"] = [b for b in v["b"] if b[0] >= 8 or not _cl.contains(shapely.Point(np.mean(b[5][0::2]), np.mean(b[5][1::2])))]
    _nc += _n0 - len(v["b"])
log("prédios removidos sob marcos", _nc)
RSAMP = []                                    # (x, z, y da pista, meia largura) para assentar o terreno sob as ruas
RL = []                                       # ruas para placas: (linha xz, classe, largura, nome, mão única, vel., conectores)
# nível (level_rules do Overture: 0 chão, 1, 2, 3...) para empilhar pontes que se cruzam; casado pela geometria
_gk = lambda g: tuple(round(v, 7) for v in (*g.coords[0], *g.coords[-1]))
LVL = {_gk(g): lr for g, lr in geoms(f"""select geometry, level_rules from '{RAW}/segments.parquet'
    where level_rules is not null and len(level_rules) > 0 and bbox.xmin < {E + .01} and bbox.xmax > {W - .01} and bbox.ymin < {N + .01} and bbox.ymax > {S - .01}""")}
# alças (subclass link do Overture, sem largura): 1 faixa (Street View: acessos da Florestan/Dutra têm 1 faixa; 2 faixas
# vão em vias.json "largura"). Saída/entrada paralela: o eixo da alça sai do eixo da via principal no mapa; aqui, nos
# primeiros 70 m, ele é empurrado para fora até a alça ficar colada na borda da principal (faixa que se separa, sem
# curvar por cima das faixas da principal)
LINK_W = 4.8
_LNK = {_gk(g): i_ for g, i_ in geoms(f"""select geometry, id from '{RAW}/segments.parquet' where subclass = 'link'
    and bbox.xmin < {E + .01} and bbox.xmax > {W - .01} and bbox.ymin < {N + .01} and bbox.ymax > {S - .01}""")}
ISLNK = {ri for ri, r_ in enumerate(rows) if r_[1] != "rail" and _gk(r_[0]) in _LNK}
# alças de 2+ faixas (vias.json {"ids": [início do id Overture], "largura", "classe"?, "corta"?}): a largura entra aqui, antes da saída
# paralela. "corta" (0-1): a largura vale até essa fração; dali em diante a alça segue com 1 faixa.
_al = {i_[:8]: ri for ri in ISLNK for i_ in [_LNK[_gk(rows[ri][0])]]}; _na = 0
for _v in json.loads((ROOT / "tools/vias.json").read_text(encoding="utf-8")):
    for i_ in _v.get("ids", []):
        if i_ not in _al: log("vias.json: alça fora do mapa", i_); continue
        ri = _al[i_]; r_ = list(rows[ri]); f_ = _v.get("corta")
        if f_:
            g_ = r_[0]; no_ = {"connector_id": "corte" + i_, "at": 1.0}; b_ = list(r_)
            b_[0] = shapely.ops.substring(g_, f_, 1, normalized=True); r_[0] = shapely.ops.substring(g_, 0, f_, normalized=True)
            b_[8] = [{**no_, "at": 0.0}] + [{**c_, "at": (c_["at"] - f_) / (1 - f_)} for c_ in r_[8] or [] if c_["at"] > f_]
            r_[8] = [{**c_, "at": c_["at"] / f_} for c_ in r_[8] or [] if c_["at"] <= f_] + [no_]
            if _gk(g_) in LVL: LVL[_gk(r_[0])] = LVL[_gk(b_[0])] = LVL[_gk(g_)]
            ISLNK.add(len(rows)); rows.append(tuple(b_))
        r_[4] = [{"value": _v["largura"]}]; r_[2] = _v.get("classe", r_[2]); rows[ri] = tuple(r_); _na += 1
log("alças com 2+ faixas", _na)
# Anel Viário (vias.json {"pista": [lat, lat], "mao": "N"/"S"/"NS", "nome", "largura"}): largura por mão, vista no Street View; é
# via urbana (trunk: sem acostamento). Onde as mãos estão mais perto que a largura + 1,2 m, os dois eixos se afastam por igual.
ANEL = {}; _an = {}
for _v in json.loads((ROOT / "tools/vias.json").read_text(encoding="utf-8")):
    if "pista" not in _v: continue
    for ri, r_ in enumerate(rows):
        if r_[1] != "road" or r_[5] != _v["nome"] or r_[2] not in ("motorway", "trunk", "primary") or (ri in ISLNK and not _v.get("alca")): continue
        g_ = r_[0]; mo_ = "N" if g_.coords[-1][1] > g_.coords[0][1] else "S"
        if mo_ in _v["mao"] and _v["pista"][0] <= g_.interpolate(0.5, normalized=True).y <= _v["pista"][1]:
            r_ = list(r_); r_[4] = [{"value": _v["largura"]}]; r_[2] = "trunk" if r_[2] == "motorway" else r_[2]; rows[ri] = tuple(r_)
            _an[ri] = (mo_, {"Avenida Florestan Fernandes": 14.4, "Viaduto Padre Rodolfo Komorek": 14.4}.get(r_[5], 11.7))
for nd_ in {q_[1] for q_ in _an.values()}:
    for mo_ in "NS":
        op_ = shapely.union_all([proj(rows[ri][0]) for ri, q_ in _an.items() if q_[1] == nd_ and q_[0] != mo_])
        for ri in [ri for ri, q_ in _an.items() if q_ == (mo_, nd_)]:
            C_ = np.array(shapely.segmentize(proj(rows[ri][0]), 4.0).coords)[:, :2]; Q_ = shapely.points(C_); d_ = shapely.distance(Q_, op_)
            q_ = np.array([shapely.shortest_line(a_, op_).coords[-1] for a_ in Q_]); f_ = np.where((d_ < nd_) & (d_ > 3), (nd_ - d_) / 2, 0)
            if f_.max() > 0.05: ANEL[ri] = shapely.LineString(C_ + (C_ - q_) / np.maximum(d_, 1e-6)[:, None] * f_[:, None])
            if f_.max() > 0.05: log("anel: eixo afastado", rows[ri][5], mo_, round(float(f_.max()), 1), "m; pontas", round(float(f_[0]), 2), round(float(f_[-1]), 2))
for _v in json.loads((ROOT / "tools/vias.json").read_text(encoding="utf-8")):      # {"afasta_de": via, "nome", "minimo": [[lat, m], ...]}: eixo empurrado para longe da via vizinha até a distância vista no Street View
    if "afasta_de" not in _v: continue
    m_ = sorted(_v["minimo"]); bx_ = lambda g_: g_.bounds[1] < m_[-1][0] and g_.bounds[3] > m_[0][0]
    viz_ = shapely.union_all([proj(r_[0]) for r_ in rows if r_[1] == "road" and r_[5] == _v["afasta_de"] and r_[2] == "primary" and bx_(r_[0]) and shapely.distance(r_[0], shapely.Point(_v["perto"][1], _v["perto"][0])) < 1e-4])
    for ri, r_ in enumerate(rows):
        if r_[1] != "road" or r_[5] != _v["nome"] or not bx_(r_[0]) or shapely.distance(proj(r_[0]), viz_) > 12: continue
        C_ = np.array(shapely.segmentize(proj(r_[0]), 4.0).coords)[:, :2]; Q_ = shapely.points(C_); d_ = shapely.distance(Q_, viz_)
        q_ = np.array([shapely.shortest_line(a_, viz_).coords[-1] for a_ in Q_]); la_ = to_lonlat(C_[:, 0], C_[:, 1])[1]
        f_ = np.where(d_ > 0.5, np.maximum(np.interp(la_, [x_[0] for x_ in m_], [x_[1] for x_ in m_], left=0, right=0) - d_, 0), 0)
        ANEL[ri] = shapely.LineString(C_ + (C_ - q_) / np.maximum(d_, 1e-6)[:, None] * f_[:, None]); log("eixo afastado", _v["nome"], round(float(f_.max()), 1), "m")
log("anel: trechos com largura por mão", len(_an), "eixos afastados", len(ANEL))
_drv = {ri: ANEL.get(ri) or proj(r_[0]) for ri, r_ in enumerate(rows) if r_[1] != "rail" and r_[2] in DRIVE and r_[2] != "service"}
_cm = {}
for ri in _drv:
    for c_ in rows[ri][8] or []:
        _cm.setdefault(c_["connector_id"], []).append((ri, c_["at"]))
def _dirfrom(L_, at_):                                              # vetor unitário saindo da ponta "at" ao longo da linha
    a_ = L_.interpolate(0 if at_ < 0.5 else L_.length); b_ = L_.interpolate(min(15, L_.length) if at_ < 0.5 else max(L_.length - 15, 0))
    v_ = np.array([b_.x - a_.x, b_.y - a_.y]); return v_ / (np.hypot(*v_) or 1)
LNKFIX = {}; LNKEND = {}                # LNKEND: ri -> [(ponta 0/-1, via de onde sai)]
for ri in ISLNK & _drv.keys():
    L_ = _drv[ri]; C_ = np.array(shapely.segmentize(L_, 3.0).coords); moved = False
    if L_.length < 8:
        continue
    for c_ in rows[ri][8] or []:
        if 0.02 < c_["at"] < 0.98:
            continue
        v_ = _dirfrom(L_, c_["at"]); best = None
        for rj, atj in _cm.get(c_["connector_id"], []):
            if rj == ri or rj in ISLNK or not (atj < 0.02 or atj > 0.98) or rows[rj][2] not in ("motorway", "trunk", "primary"):   # faixa de desaceleração só em via expressa/arterial
                continue
            cs = float(np.dot(v_, _dirfrom(_drv[rj], atj)))
            if cs > 0.77 and (best is None or cs > best[0]):
                best = (cs, rj)
        if best is None:
            continue
        rj = best[1]; Lj = _drv[rj]
        wj = rows[rj][4][0]["value"] if rows[rj][4] and rows[rj][4][0]["value"] else RW.get(rows[rj][2], 7)
        s_ = np.r_[0, np.cumsum(np.hypot(*np.diff(C_, axis=0).T))]
        if c_["at"] > 0.5:
            s_ = s_[-1] - s_
        far = C_[np.argmin(np.abs(s_ - min(70, s_.max())))]      # lado da alça: o do ponto a 70 m
        nf = Lj.interpolate(Lj.project(shapely.Point(far))); side = np.array([far[0] - nf.x, far[1] - nf.y])
        lw_ = rows[ri][4][0]["value"] if rows[ri][4] and rows[ri][4][0]["value"] else LINK_W
        for k in np.nonzero(s_ < (110 if rj in ANEL else 70))[0]:
            dmin = wj / 2 - lw_ / 2 + lw_ * min(1.0, s_[k] / 20)   # abre em 20 m: ponta dentro da via, sem toco cego na borda
            P_ = shapely.Point(C_[k]); q_ = Lj.interpolate(Lj.project(P_)); dv = np.array([C_[k][0] - q_.x, C_[k][1] - q_.y]); d_ = np.hypot(*dv)
            if d_ < dmin:
                n_ = dv / d_ if d_ > 0.2 and np.dot(dv, side) > 0 else side / (np.hypot(*side) or 1)
                C_[k] = [q_.x + n_[0] * dmin, q_.y + n_[1] * dmin]; moved = True
        LNKEND.setdefault(ri, []).append((0 if c_["at"] < 0.5 else -1, rj))
    if moved:
        LNKFIX[ri] = shapely.LineString(C_)
log("alças (link):", len(ISLNK), "com saída paralela", len(LNKFIX))
RLV = {}
RG = {}
for ri, (g, sub, cls, flags, widths, name, acc, speeds, conns) in enumerate(rows):
    cls = "rail" if sub == "rail" else (cls if cls in RW else "unknown")
    if sub == "rail" and g.length < 1e-4:
        continue
    line = LNKFIX.get(ri) or ANEL.get(ri) or proj(g)
    if not AREA_BUF.intersects(line):
        continue
    L = line.length
    pts, y = prof(line, cls)
    if ri in ADJ:
        _aj = np.asarray(ADJ[ri], float)                            # alça deslocada (LNKFIX) tem outra contagem de pontos
        y = y + (_aj if len(_aj) == len(y) else np.interp(np.linspace(0, 1, len(y)), np.linspace(0, 1, len(_aj)), _aj))
    # posição relativa ao longo da linha para as flags de ponte
    t = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(pts, axis=0).T))]) / max(L, 1e-6)
    bridge = np.zeros(len(pts), bool)
    for f in flags or []:
        if "is_bridge" in f["values"] or "is_covered" in f["values"]:
            a0, b0 = f["between"] or (0, 1)
            m = (t >= a0) & (t <= b0)
            if m.sum() >= 2:
                idx = np.nonzero(m)[0]
                ya, yb = y[idx[0]], y[idx[-1]]
                tt = (t[idx] - t[idx[0]]) / max(t[idx[-1]] - t[idx[0]], 1e-6)
                span = L * (b0 - a0)
                y[idx] = np.maximum(ya + (yb - ya) * tt, y[idx])          # reto entre as cabeceiras; o vão livre vem depois
                bridge[idx] = True
    RG[ri] = (line, pts, y, bridge, cls, L, t)
    if _gk(g) in LVL:
        RLV[ri] = LVL[_gk(g)]

# ---------------------------------------------------------------- pontes: vão livre sobre o que passa embaixo
# tabuleiro >= via de baixo + vão (6,8 m sob pista, 7,5 m sobre trilho, 3,6 m sobre passeio) e rampa de 5% (veículo)
# ou 8% (passarela) que continua pelas ruas ligadas às pontas (aterro de acesso; o terreno acompanha via RSAMP)
FOOT = {"pedestrian", "footway", "cycleway", "path", "steps", "track"}
fam = lambda c: "foot" if c in FOOT else "rail" if c == "rail" else "drive"
GR = lambda c: 0.08 if c in FOOT else 0.04          # acesso de viaduto: 4% (suave, como no Komorek)
_ui = [ri for ri in RG if not any("is_tunnel" in f["values"] for f in rows[ri][3] or [])]
_ul = [shapely.LineString(RG[ri][1]) for ri in _ui]
_ut = shapely.STRtree(_ul)
SS = {ri: np.concatenate([[0], np.cumsum(np.hypot(*np.diff(v[1], axis=0).T))]) for ri, v in RG.items()}
_Y0 = {ri: v[2].copy() for ri, v in RG.items()}   # perfil original (segue o terreno)
def lift(ri, sc, hc):
    # o EXCESSO sobre o perfil original cai GR por metro (rampa encosta na rua; em descida não ergue o morro inteiro)
    y, cls, y0 = RG[ri][2], RG[ri][4], _Y0[ri]
    sc = np.asarray(sc, float); ex = np.asarray(hc, float) - np.interp(sc, SS[ri], y0)
    env = y0 + np.max(ex[None, :] - GR(cls) * np.abs(SS[ri][:, None] - sc[None, :]), axis=1)
    up = env > y + 0.05
    y[up] = env[up]
    return bool(up.any())
def _lvl(ri, u):
    for r_ in RLV.get(ri, []):
        a_, b_ = r_["between"] or (0, 1)
        if a_ - 0.01 <= u <= b_ + 0.01:
            return r_["value"] or 0
    return 0
log("pistas com nível (level_rules)", len(RLV))
CONN = {}
for ri in RG:
    for c_ in rows[ri][8] or []:
        CONN.setdefault(c_["connector_id"], []).append((ri, c_["at"]))
# trincheiras (tools/trincheiras.json, conferidas no Street View): a via desce sob as pontes, que ficam na cota do
# terreno, em vez de a ponte subir. Envelope por distância em linha reta a cada cruzamento (as duas pistas e todos os
# trechos da via descem juntos, sem degrau entre trechos); fora do envelope a via segue o perfil original.
TRINCH, TACC, TDN = {}, set(), {}                    # ri -> (talude, plano) para o corte do terreno; acessos já em rampa
_TJ = json.loads((ROOT / "tools/trincheiras.json").read_text(encoding="utf-8")) if (ROOT / "tools/trincheiras.json").exists() else []
for _t in _TJ:
    _bx = shapely.box(*proj(shapely.box(*_t["bbox"])).bounds)
    _tr = [ri for ri in RG if rows[ri][5] == _t["nome"] and not RG[ri][3].any() and _bx.intersects(RG[ri][0])]
    _cx = []                                                      # (x, z, cota da via sob a ponte)
    for ri in _tr:
        for j in _ut.query(RG[ri][0], predicate="intersects"):
            rj = _ui[j]
            if rj == ri or not RG[rj][3].any() or rows[rj][5] == _t["nome"]:
                continue
            p_ = RG[ri][0].intersection(_ul[j])
            for q in getattr(p_, "geoms", [p_]):
                if q.geom_type != "Point" or not _bx.contains(q):
                    continue
                su = _ul[j].project(q)
                k_ = min(np.searchsorted(SS[rj], su), len(SS[rj]) - 1)
                if not RG[rj][3][k_]:
                    continue                                      # cruza a ponte fora do tabuleiro
                _cx.append((q.x, q.y, float(np.interp(su, SS[rj], _Y0[rj])) - _t["folga"]))
    _cx = np.array(_cx) if _cx else np.zeros((0, 3))
    _nb, _dmax = 0, 0.0
    if len(_cx):                                                  # eixo de referência: o maior trecho contínuo da via no bbox
        _ax = shapely.line_merge(shapely.union_all([RG[ri][0] for ri in _tr]))
        _ax = max(getattr(_ax, "geoms", [_ax]), key=lambda g_: g_.length)
        _cs = shapely.line_locate_point(_ax, shapely.points(_cx[:, :2]))
        _o = np.argsort(_cs); _cs, _cy = _cs[_o], _cx[_o, 2]
        _ks, _ky = [], []                                         # cruzamentos a < 30 m (as duas pistas, ponte dupla): o mais baixo
        for s_, y_ in zip(_cs, _cy):
            if _ks and s_ - _ks[-1] < 30:
                _ky[-1] = min(_ky[-1], y_)
            else:
                _ks.append(s_); _ky.append(y_)
        _ks, _ky = np.array(_ks), np.array(_ky)
    for ri in _tr:
        if not len(_cx):
            break
        pts, y = RG[ri][1], RG[ri][2]
        sp = shapely.line_locate_point(_ax, shapely.points(pts))
        # projeção no eixo (outra pista, a até ~50 m) salta 12-16 m em 4 m e dava ressaltos de 0,6 m: avança junto com a pista
        b_ = np.polyfit(SS[ri], sp, 1)[0] if ri in SS and len(sp) > 2 else 0
        if abs(b_) > 0.5:
            b_ = np.sign(b_); sp = np.median(sp - b_ * SS[ri]) + b_ * SS[ri]
        # entre cruzamentos: reta de um ao outro (corte contínuo); antes do 1º e depois do último: rampa até o perfil original
        env = np.interp(sp, _ks, _ky) + _t["rampa"] * (np.maximum(_ks[0] - sp, 0) + np.maximum(sp - _ks[-1], 0))
        dn = env < y - 0.05
        if dn.any():
            _dmax = max(_dmax, float((y[dn] - env[dn]).max()))
            y[dn] = env[dn]; _Y0[ri][dn] = env[dn]; _nb += 1
        TRINCH[ri] = (_t["talude"], _t["plano"]); TDN[ri] = dn          # dn: pontos rebaixados (só esses ficam fixos)
    # acessos ligados à trincheira descem junto (4%), em cadeia, até reencontrar o perfil original; ponte/túnel não
    _q, _nl = list(_tr), 0
    for _ in range(10):
        _nx = []
        for ri in _q:
            for c_ in rows[ri][8] or []:
                if 0.02 < c_["at"] < 0.98:
                    continue
                hc = RG[ri][2][0] if c_["at"] < 0.5 else RG[ri][2][-1]
                for rj, at2 in CONN.get(c_["connector_id"], []):
                    if rj == ri or rj in TRINCH or rj not in SS or fam(RG[rj][4]) != "drive" or RG[rj][3].any() \
                            or any("is_tunnel" in f["values"] for f in rows[rj][3] or []):
                        continue
                    yj = RG[rj][2]; ds_ = np.abs(SS[rj] - at2 * SS[rj][-1]); env = hc + GR(RG[rj][4]) * ds_
                    fe_ = -1 if at2 < 0.5 else 0                              # outra ponta do acesso
                    preso_ = any(rk != rj for c2 in rows[rj][8] or [] if abs(c2["at"] - (1.0 if fe_ == -1 else 0.0)) < 0.02
                                 for rk, _ in CONN.get(c2["connector_id"], []))
                    if env[fe_] < yj[fe_] - 0.05 and preso_:                  # não alcança: reta até a outra ponta (sem degrau lá)
                        env = hc + (yj[fe_] - hc) * ds_ / max(ds_[fe_], 1e-6)
                    dn = env < yj - 0.05
                    if dn.any():
                        yj[dn] = env[dn]; _Y0[rj][dn] = env[dn]; _nl += 1
                        if yj[fe_] > hc + 1:
                            TACC.add(rj)                                         # rampa que sobe do corte: já lisa
                        if not preso_ or env[fe_] < yj[fe_] - 0.05:
                            _nx.append(rj)
        _q = list(dict.fromkeys(_nx))
    log("trincheira", _t["nome"], "acessos rebaixados", _nl)
    log("trincheira", _t["nome"], "cruzamentos", len(_cx), "trechos rebaixados", _nb,
        "rebaixo máx", round(_dmax, 1))
WID = {ri: (rows[ri][4][0]["value"] if rows[ri][4] and rows[ri][4][0]["value"] else LINK_W if ri in ISLNK else RW[RG[ri][4]]) for ri in RG}
# vias conferidas no Street View (tools/vias.json): largura real (faixas x 3,5 m + acostamento), calçada de cada lado e
# ponte x aterro. Sem regra genérica: só o que foi visto. Cada item casa com a via de mesmo nome a <= 12 m do ponto.
VIAS = json.loads((ROOT / "tools/vias.json").read_text(encoding="utf-8")) if (ROOT / "tools/vias.json").exists() else []
VSOL = {}; VSW, VAT, VLAT, VFL, VRMP = {}, set(), {}, {}, {}                                   # ri -> (calçada esq, dir); ponte só no vão; lateral
_vl = {ri: shapely.LineString(RG[ri][1]) for ri in RG if fam(RG[ri][4]) == "drive"}
_nw = 0
for _v in VIAS:
    if "lat" in _v:                                                     # {"nome", "lat": [a, b], "largura"}: todas as pistas do nome nessa faixa de latitude
        for ri, L_ in _vl.items():
            if rows[ri][5] == _v["nome"] and min(_v["lat"]) <= float(to_lonlat(*L_.interpolate(0.5, normalized=True).coords[0])[1]) <= max(_v["lat"]):
                WID[ri] = float(_v["largura"]); _nw += 1
    if "pt" not in _v:
        continue
    # trecho "pt" -> "ate" (opcional): amostra a cada 8 m e pega a via de mesmo nome mais próxima de cada amostra
    _A = to_xz(np.array([_v["pt"][1], _v.get("ate", _v["pt"])[1]]), np.array([_v["pt"][0], _v.get("ate", _v["pt"])[0]]))
    _seg = shapely.LineString([(_A[0][0], _A[1][0]), (_A[0][1], _A[1][1])]) if "ate" in _v else None
    _ris = set()
    for _q in ([_seg.interpolate(t_) for t_ in np.arange(0, _seg.length + 1, 8.0)] if _seg else [None]):
        _p = _q or shapely.Point(float(_A[0][0]), float(_A[1][0]))
        _c = [(L_.distance(_p), ri) for ri, L_ in _vl.items() if (not _v.get("nome") or (rows[ri][5] or "") == _v["nome"]) and L_.distance(_p) < 12]
        if _c:
            _ris.add(min(_c)[1])
    if not _ris:
        log("vias.json: sem via para", _v.get("nome"), _v["pt"]); continue
    for ri in sorted(_ris):
        if "largura" in _v:
            WID[ri] = float(_v["largura"]); _nw += 1
        if "calcada" in _v:
            VSW[ri] = tuple(_v["calcada"])
        if _v.get("ponte") == "aterro":
            VAT.add(ri)
        if _v.get("face") == "verde":                                   # face externa do tabuleiro pintada de verde
            VFL[ri] = VFL.get(ri, 0) | 1024
        if _v.get("arvores") is False:                                 # 4096: sem árvores de calçada (cliente)
            VFL[ri] = VFL.get(ri, 0) | 4096
        if _v.get("alambrado") is False:
            VFL[ri] = VFL.get(ri, 0) | 128
        if "defensa" in _v:                                             # [esquerda, direita] no sentido do traçado
            VFL[ri] = VFL.get(ri, 0) | (256 if _v["defensa"][0] else 0) | (512 if _v["defensa"][1] else 0)
        if "rampa_ate" in _v and ri == min(_ris, key=lambda r_: _vl[r_].distance(shapely.Point(float(_A[0][0]), float(_A[1][0])))):
            _pl = [_v["pt"]] + list(_v.get("rampa_por", [])) + [_v["rampa_ate"]]          # polilinha [lat, lon]
            _B = to_xz(np.array([q_[1] for q_ in _pl]), np.array([q_[0] for q_ in _pl]))
            VRMP[len(VRMP)] = (rows[ri][5], RG[ri][4], shapely.LineString(np.column_stack(_B)), _v.get("cotas"))
        if "solido" in _v:                                              # [lat, lat]: o mapa diz ponte, no real é rampa maciça
            VSOL[ri] = sorted(_v["solido"])
        if "sem_defensa_lado" in _v:                                    # [esquerda, direita]: borda sem defensa
            VFL[ri] = VFL.get(ri, 0) | (8192 if _v["sem_defensa_lado"][0] else 0) | (16384 if _v["sem_defensa_lado"][1] else 0)
        if "lateral" in _v:                                             # [esquerda, direita]: "muro", "talude", "aberto"
            VLAT[ri] = tuple(_v["lateral"])
log("vias.json: larguras", _nw, "calçadas", len(VSW), "pontes só no vão", len(VAT))
# ponte só onde passa por cima de algo (Street View: viadutos têm vão curto sobre a via e aterro com talude de grama nas
# cabeceiras). O trecho de ponte do mapa vai até longe da via cruzada; fora do vão vira pista em aterro (talude), a não ser
# sobre água ou bem alta sobre o terreno (viaduto de vale).
_WG = []
for g_, _c in geoms(f"select geometry, class from '{RAW}/water.parquet' where geometry is not null"):
    for p_ in getattr(g_, "geoms", [g_]):
        p_ = proj(p_)
        _WG.append(p_.buffer({"river": 15, "canal": 5}.get(_c, 3)) if p_.geom_type == "LineString" else p_)
_WT = shapely.STRtree(_WG)
_ncv = _nbr0 = 0
for ri, (line, pts, y, br, cls, L, t) in RG.items():
    if not br.any() or fam(cls) == "rail" or ri not in VAT:            # só pontes conferidas no Street View (vias.json)
        continue
    keep_ = np.zeros(len(pts), bool)
    g_ = ground(pts[:, 0], pts[:, 1])
    keep_ |= y - g_ > 7.0                                            # vão alto: viaduto de vale
    bl = shapely.LineString(pts)
    for j in _ut.query(bl.buffer(1.0), predicate="intersects"):     # via, trilho ou calçada cruzada por baixo
        rj = _ui[j]
        if rj == ri:
            continue
        p_ = bl.intersection(_ul[j])
        for q in getattr(p_, "geoms", [p_]):
            if q.geom_type != "Point":
                continue
            su = _ul[j].project(q)
            if min(su, _ul[j].length - su) < 4:                     # ligação nas pontas: não é passagem
                continue
            sb = bl.project(q); m_ = WID[rj] / 2 + 8.0
            keep_ |= np.abs(SS[ri] - sb) < m_
    for j in _WT.query(bl, predicate="intersects"):                 # água
        wb_ = _WG[j].buffer(6.0)
        keep_ |= shapely.contains_xy(wb_, pts[:, 0], pts[:, 1])
        for q in getattr(bl.intersection(_WG[j]), "geoms", []) or [bl.intersection(_WG[j])]:
            if not q.is_empty:
                sb = bl.project(shapely.Point(q.coords[0])); keep_ |= np.abs(SS[ri] - sb) < 6.0
    nb_ = br & ~keep_
    if nb_.any():
        _nbr0 += int(br.sum()); _ncv += int(nb_.sum()); br[nb_] = False
log("pontes: pontos de tabuleiro", _nbr0, "viraram aterro com talude", _ncv)
REQ = {}                                      # ri -> [(s, cota mínima)] de todas as rodadas
for _rodada in range(4):                      # repete: rampa de um viaduto pode erguer a via sob outra ponte
    need, nskip = {}, 0
    for ri, (line, pts, y, br, cls, L, t) in RG.items():
        if not br.any():
            continue
        idx = np.nonzero(br)[0]
        for run in np.split(idx, np.nonzero(np.diff(idx) > 1)[0] + 1):
            if len(run) < 2:
                continue
            bl = shapely.LineString(pts[run])
            for j in _ut.query(bl, predicate="intersects"):
                rj = _ui[j]; ul = _ul[j]
                if rj == ri:
                    continue
                p_ = bl.intersection(ul)
                for q in getattr(p_, "geoms", [p_]):
                    if q.geom_type != "Point":
                        continue
                    su, sb = ul.project(q), bl.project(q)
                    if min(su, ul.length - su) < 4 or min(sb, bl.length - sb) < 3:      # ligação nas pontas, não passagem
                        continue
                    us = SS[rj]
                    ponte_ = RG[rj][3][min(np.searchsorted(us, su), len(us) - 1)]
                    if ponte_ and _lvl(ri, (SS[ri][run[0]] + sb) / max(SS[ri][-1], 1e-6)) <= _lvl(rj, su / max(us[-1], 1e-6)):
                        continue                                                    # outra ponte no mesmo nível ou acima
                    ucls = RG[rj][4]
                    yu_ = RG[rj][2] if ponte_ else np.minimum(RG[rj][2], _Y0[rj] + 1.0)
                    req = np.interp(su, us, yu_) + (3.6 if ucls in FOOT else 7.5 if ucls == "rail" else 6.8)
                    if req - np.interp(SS[ri][run[0]] + sb, SS[ri], y) > 12:            # via de baixo mal medida: ignora
                        nskip += 1; continue
                    need.setdefault(ri, []).append((SS[ri][run[0]] + sb, req))
    for ri, v in need.items():
        REQ.setdefault(ri, []).extend(v)
    queue = [ri for ri, v in need.items() if lift(ri, *zip(*v))]
    nbr, nacc = len(queue), 0
    for _ in range(10):
        nxt = []
        for ri in queue:
            y, cls = RG[ri][2], RG[ri][4]
            for c_ in rows[ri][8] or []:
                if 0.02 < c_["at"] < 0.98:
                    continue
                hc = y[0] if c_["at"] < 0.5 else y[-1]
                for rj, at2 in CONN.get(c_["connector_id"], []):
                    if rj != ri and fam(RG[rj][4]) == fam(cls) and rj in SS and not any("is_tunnel" in f["values"] for f in rows[rj][3] or []):
                        if lift(rj, [at2 * SS[rj][-1]], [hc]):
                            nxt.append(rj); nacc += 1
        queue = list(dict.fromkeys(nxt))
    if not nbr:
        break
    log("pontes erguidas p/ vão livre", nbr, "acessos em rampa", nacc, "cruzamentos ignorados", nskip)

# ---------------------------------------------------------------- pistas paralelas coladas no mesmo nível
# lateral/marginal colada na pista principal (vão < 4 m, paralelas, no chão): no real é o mesmo nível com zebrado entre elas;
# o MDE de 30 m inventava degraus de 3-4 m. Nivela pela média, com transição cossenoidal de 40 m além do trecho colado.
_wd = lambda ri: rows[ri][4][0]["value"] if rows[ri][4] and rows[ri][4][0]["value"] else RW[RG[ri][4]]
def _paralelas(chao=True):
    _pp = []
    for ri, (line, pts, y, br, cls, L, t) in RG.items():
        if fam(cls) != "drive" or len(y) < 2 or any("is_tunnel" in f["values"] for f in rows[ri][3] or []):
            continue
        ok_ = (~br) & ((y < ground(pts[:, 0], pts[:, 1]) + 1.5) | (not chao)) & (y - _Y0[ri] < 1.5)   # rampa de viaduto: não mexe
        d_ = np.gradient(pts, axis=0); d_ /= np.maximum(np.hypot(d_[:, 0], d_[:, 1]), 1e-6)[:, None]
        for i in np.nonzero(ok_)[0]:
            _pp.append((ri, i, pts[i, 0], pts[i, 1], d_[i, 0], d_[i, 1]))
    _pp = np.array(_pp)
    _lv = {}
    if len(_pp):
        _st = shapely.STRtree(shapely.points(_pp[:, 2], _pp[:, 3]))
        a_, b_ = _st.query(shapely.points(_pp[:, 2], _pp[:, 3]), predicate="dwithin", distance=26)
        k_ = _pp[a_, 0] < _pp[b_, 0]; a_, b_ = a_[k_], b_[k_]
        dist_ = np.hypot(_pp[a_, 2] - _pp[b_, 2], _pp[a_, 3] - _pp[b_, 3])
        par_ = np.abs(_pp[a_, 4] * _pp[b_, 4] + _pp[a_, 5] * _pp[b_, 5]) > 0.95
        hw_ = np.array([_wd(int(r)) / 2 for r in _pp[a_, 0]]) + np.array([_wd(int(r)) / 2 for r in _pp[b_, 0]])
        lat_ = np.abs((_pp[b_, 2] - _pp[a_, 2]) * _pp[a_, 5] - (_pp[b_, 3] - _pp[a_, 3]) * _pp[a_, 4])     # distância lateral
        nm_ = np.array([rows[int(r)][5] is not None and rows[int(r)][5] == rows[int(q)][5] for r, q in zip(_pp[a_, 0], _pp[b_, 0])], bool)
        ok_ = par_ & ((lat_ - hw_ < 4) | (nm_ & (lat_ - hw_ < 15))) & (dist_ - lat_ < 3)   # mesma avenida: canteiro até 15 m
        _tl = np.array(list(TRINCH), float)                          # trincheira nunca é puxada; a via de fora colada a acompanha
        _ta, _tb = np.isin(_pp[a_, 0], _tl), np.isin(_pp[b_, 0], _tl)
        _pin = np.array([bool(TDN[int(r)][int(i)]) if int(r) in TDN else False for r, i in _pp[:, :2]])
        _ta, _tb = _ta & ~_tb & _pin[a_], _tb & ~_ta & _pin[b_]    # fixa só a trincheira onde ela desceu; fora disso nivela normal
        _ac = [rk for ri in TRINCH for c_ in rows[ri][8] or [] for rk, _ in CONN.get(c_["connector_id"], [])]
        _ac = np.array([rk for rk in _ac if rk not in TRINCH and rk not in TACC], float)   # acesso colado (não rampa já feita) acompanha
        ok_ &= (_ta == _tb) | np.where(_ta, np.isin(_pp[b_, 0], _ac), np.isin(_pp[a_, 0], _ac))
        pr_ = {}
        for a, b, ta, tb in zip(a_[ok_], b_[ok_], _ta[ok_], _tb[ok_]):
            ra, ia, rb, ib = int(_pp[a, 0]), int(_pp[a, 1]), int(_pp[b, 0]), int(_pp[b, 1])
            pr_.setdefault((ra, rb, ta, tb), []).append((ia, ib))
        for (ra, rb, ta, tb), lst in pr_.items():
            if len({ia for ia, _ in lst}) < 3:                      # encontro de esquina, não pista colada
                continue
            for ia, ib in lst:
                dy = (RG[rb][2][ib] - RG[ra][2][ia]) / 2
                if ta != tb:                                         # só a de fora se move, até 2,5 m (no alto do corte: não)
                    if 0.15 < abs(dy) <= 1.25:
                        if ta: _lv.setdefault(rb, {}).setdefault(ib, []).append(-2 * dy)
                        else: _lv.setdefault(ra, {}).setdefault(ia, []).append(2 * dy)
                elif 0.15 < abs(dy) <= 2.5:
                    _lv.setdefault(ra, {}).setdefault(ia, []).append(dy); _lv.setdefault(rb, {}).setdefault(ib, []).append(-dy)
    for ri, dd in _lv.items():
        S_ = SS[ri]; ix = np.array(sorted(dd)); val = np.array([np.mean(dd[i]) for i in ix])
        D_ = np.interp(S_, S_[ix], val)
        far_ = np.maximum(np.maximum(S_[ix[0]] - S_, S_ - S_[ix[-1]]), 0)
        D_ = D_ * 0.5 * (1 + np.cos(np.pi * np.clip(far_ / 40.0, 0, 1)))
        if len(D_) >= 5:                                           # correção lisa ao longo da pista (sem dobra de rampa)
            D_ = np.convolve(np.pad(D_, 4, mode='edge'), np.ones(9) / 9, mode='valid')
        RG[ri][2][:] += D_
    return len(_lv)
log("pistas paralelas niveladas", _paralelas())
# ---------------------------------------------------------------- tabuleiro e acessos lisos, acesso em muro, pistas gêmeas
# fechamento (dilata e suaviza com a mesma janela): nunca fica abaixo do vão pedido e as cristas viram curva vertical;
# pontas presas para casar com a rua vizinha. Trecho erguido > 1,2 m sobre o terreno vira acesso em muro de arrimo
# (sem aterro de terra: o talude de 10 m de grade enterrava a via de baixo).
def _deck(ri):
    # tabuleiro reto: corda entre as cabeceiras + uma só curva vertical para o vão livre (sem ondular)
    line, pts, y, br, cls, L, t = RG[ri]
    if not br.any() or fam(cls) != "drive":
        return
    g0 = ground(pts[:, 0], pts[:, 1]) + 0.3
    idx_ = np.nonzero(br)[0]
    for run in np.split(idx_, np.nonzero(np.diff(idx_) > 1)[0] + 1):
        a_, b_ = max(run[0] - 1, 0), min(run[-1] + 1, len(y) - 1)
        if b_ - a_ < 2:
            continue
        S_ = SS[ri][a_:b_ + 1]; u_ = (S_ - S_[0]) / max(S_[-1] - S_[0], 1e-6)
        # Street View: tabuleiros retos (rampa constante), sem arco. Só se o vão livre pedir, sobe por igual no meio com
        # transição curta nas pontas (patamar)
        ch_ = y[a_] + (y[b_] - y[a_]) * u_
        bump_ = np.clip(np.minimum(u_, 1 - u_) / 0.15, 0, 1); bump_ = 0.5 - 0.5 * np.cos(np.pi * bump_)
        c_ = max([0.0] + [(r_ - np.interp(s_, S_, ch_)) / max(np.interp(s_, S_, bump_), 0.15) for s_, r_ in REQ.get(ri, []) if S_[0] <= s_ <= S_[-1]])
        y[a_:b_ + 1] = ch_ + c_ * bump_
LIFT = {}
for ri, (line, pts, y, br, cls, L, t) in RG.items():
    if len(y) < 5:
        continue
    g0 = ground(pts[:, 0], pts[:, 1]) + 0.3
    if not (br.any() or (y > g0 + 0.4).any()):
        continue
    # média móvel ~44 m (reta continua reta; pontas presas com a inclinação, como em prof) ...
    k = 7 if cls in FOOT else 11
    y[:] = np.concatenate([[y[0]], np.convolve(np.pad(y, k // 2, mode="reflect", reflect_type="odd"), np.ones(k) / k, mode="valid")[1:-1], [y[-1]]])
    # ... e onde o vão livre ficou curto, levanta com uma lombada cossenoidal de 40 m (sem quina)
    for _ in range(3):
        for sc_, req_ in REQ.get(ri, []):
            d_ = req_ - np.interp(sc_, SS[ri], y)
            if d_ > 0.02:
                u_ = np.clip(np.abs(SS[ri] - sc_) / 40.0, 0, 1)
                y += d_ * 0.5 * (1 + np.cos(np.pi * u_))
    _deck(ri)
    up = (~br) & (y > g0 + 1.2)
    if up.any():
        LIFT[ri] = up
log("acessos em muro de arrimo", len(LIFT))

# pistas gêmeas (mãos separadas em dois tabuleiros paralelos): no real é um tabuleiro só com mureta no meio.
# nivela as duas, marca o lado interno (sem guarda-corpo) e gera a laje do meio + New Jersey central.
_tp = []
for ri, (line, pts, y, br, cls, L, t) in RG.items():
    hi_ = br | (LIFT[ri] & (y > ground(pts[:, 0], pts[:, 1]) + 1.5) if ri in LIFT else br)   # aterro alto também: canteiro em V virava fosso
    if hi_.any() and fam(cls) == "drive":
        d_ = np.gradient(pts, axis=0); d_ /= np.maximum(np.hypot(d_[:, 0], d_[:, 1]), 1e-6)[:, None]
        for i in np.nonzero(hi_)[0]:
            _tp.append((ri, i, pts[i, 0], pts[i, 1], d_[i, 0], d_[i, 1]))
TWIN = {}                                     # ri -> array de lado (+1 esquerda, -1 direita, 0 nada) por ponto
MED = []                                      # (ri, [(i, rj, j)]) para a laje do meio
if _tp:
    _tp = np.array(_tp); _tt = shapely.STRtree(shapely.points(_tp[:, 2], _tp[:, 3]))
    a_, b_ = _tt.query(shapely.points(_tp[:, 2], _tp[:, 3]), predicate="dwithin", distance=24.0)
    k_ = _tp[a_, 0] != _tp[b_, 0]; a_, b_ = a_[k_], b_[k_]
    dx_, dz_ = _tp[b_, 2] - _tp[a_, 2], _tp[b_, 3] - _tp[a_, 3]
    tx_, tz_ = _tp[a_, 4], _tp[a_, 5]
    lat = dx_ * tz_ - dz_ * tx_                                     # componente na normal esquerda (tz, -tx)
    lon_ = dx_ * tx_ + dz_ * tz_
    par = np.abs(tx_ * _tp[b_, 4] + tz_ * _tp[b_, 5]) > 0.966
    wa = np.array([WID[int(r)] for r in _tp[a_, 0]]); wb = np.array([WID[int(r)] for r in _tp[b_, 0]])
    gap = np.abs(lat) - wa / 2 - wb / 2
    ya_ = np.array([RG[int(r)][2][int(i)] for r, i in _tp[a_, :2]]); yb_ = np.array([RG[int(r)][2][int(i)] for r, i in _tp[b_, :2]])
    ok_ = par & (np.abs(lon_) < 3) & (gap > -1) & (gap < 8) & (np.abs(ya_ - yb_) < 2.6)   # nível diferente = não é gêmea (Komorek: mãos em rampa opostas, até ~1,6 m)
    a_, b_, lat = a_[ok_], b_[ok_], lat[ok_]
    o_ = np.lexsort((np.abs(lon_[ok_]), a_)); a_, b_, lat = a_[o_], b_[o_], lat[o_]
    f_ = np.r_[True, a_[1:] != a_[:-1]]; a_, b_, lat = a_[f_], b_[f_], lat[f_]
    pairs = {}; _lev = set()
    for a1, b1, l1 in zip(a_, b_, lat):
        ra, ia, rb, ib = int(_tp[a1, 0]), int(_tp[a1, 1]), int(_tp[b1, 0]), int(_tp[b1, 1])
        TWIN.setdefault(ra, np.zeros(len(RG[ra][2]), int))[ia] = 1 if l1 > 0 else -1
        pairs.setdefault((ra, rb), []).append((ia, ib))
    for (ra, rb), lst in list(pairs.items()):                      # buracos no par (amostras fora de esquadro): ponto mais próximo da outra
        have = dict(lst); A_, B_ = RG[ra][1], RG[rb][1]
        dA = np.gradient(A_, axis=0); dA /= np.maximum(np.hypot(dA[:, 0], dA[:, 1]), 1e-6)[:, None]
        def _try(ia):
            dd = np.hypot(B_[:, 0] - A_[ia, 0], B_[:, 1] - A_[ia, 1]); ib = int(np.argmin(dd))
            gp = dd[ib] - WID[ra] / 2 - WID[rb] / 2
            if not (-1 < gp < 8 and abs(RG[ra][2][ia] - RG[rb][2][ib]) < 2.6):
                return False
            have[ia] = ib
            l_ = (B_[ib, 0] - A_[ia, 0]) * dA[ia, 1] - (B_[ib, 1] - A_[ia, 1]) * dA[ia, 0]
            TWIN.setdefault(ra, np.zeros(len(RG[ra][2]), int))[ia] = 1 if l_ > 0 else -1
            return True
        lo, hi = min(have), max(have)
        for ia in range(lo, hi + 1):
            if ia not in have:
                _try(ia)
        for st, i0 in ((-1, lo), (1, hi)):                         # segue além do trecho alto enquanto as pistas seguem juntas (sem fosso onde a laje acaba)
            ia, run = i0 + st, 0.0
            while 0 <= ia < len(A_) and run < 15 and _try(ia):
                run += float(np.hypot(*(A_[ia] - A_[ia - st]))); ia += st
        pairs[(ra, rb)] = sorted(have.items())
    for (ra, rb), lst in pairs.items():
        for ia, ib in lst:                                          # mesma cota dos dois lados da mureta
            yy = max(RG[ra][2][ia], RG[rb][2][ib]); RG[ra][2][ia] = RG[rb][2][ib] = yy
        _lev.update((ra, rb))
        if ra < rb or (rb, ra) not in pairs:
            MED.append((ra, rb, sorted(lst)))
for ri in (_lev if _tp is not None and len(_tp) else []):       # nivelamento ponto a ponto deixa quina: suaviza de novo
    y = RG[ri][2]
    if len(y) >= 5:
        y[:] = np.concatenate([[y[0]], np.convolve(np.pad(y, 5, mode="reflect", reflect_type="odd"), np.ones(11) / 11, mode="valid")[1:-1], [y[-1]]])
for _ in range(3):                                                # de novo depois de alisar as rampas (que desfaziam o nível)
    _n2 = _paralelas(chao=False)
log("pistas paralelas reniveladas", _n2)
_nj = 0
for _it in range(4):                                               # repete: transição de um nó mexe no vizinho
    for _cid, _lst in CONN.items():                                    # pontas no mesmo nó: mesma cota (sem degrau)
        _e = [(ri, 0 if at < 0.02 else -1) for ri, at in _lst if ri in RG and (at < 0.02 or at > 0.98)]
        if len(_e) < 2:
            continue
        _ys = [RG[ri][2][k] for ri, k in _e]
        _sp = max(_ys) - min(_ys)
        if _sp < 0.03 or (_sp > 3 and any(RG[ri][3][k] for ri, k in _e)):   # > 3 m com ponte: níveis diferentes de verdade
            continue
        _m = float(np.mean(_ys)); _nj += 1; _tp_ = max(10.0, 12 * _sp)      # transição ~8% no máximo
        for ri, k in _e:
            y_, s_ = RG[ri][2], SS[ri]
            d_ = s_ if k == 0 else s_[-1] - s_
            y_ += (_m - y_[k]) * 0.5 * (1 + np.cos(np.pi * np.clip(d_ / _tp_, 0, 1)))
log("cruzamentos nivelados", _nj)
# ---------------------------------------------------------------- junções em desnível: cota única onde as pistas se sobrepõem
# (Street View: ramos que se separam/juntam têm o mesmo nível no gore, com rampa suave depois). Relaxação iterativa na
# rede inteira: pista sobreposta em planta à outra (fora de ponte, desnível < 3 m) fica na mesma cota; pontas no mesmo nó
# iguais; perfil alisado (curva vertical); presa fracamente à cota anterior; pontes mantêm o vão livre (REQ).
for ri in RG:                                                       # tabuleiros retos de novo (gêmeas/paralelas mexeram)
    _deck(ri)
_sv = [ri for ri in RG if fam(RG[ri][4]) == "drive" and len(RG[ri][2]) >= 2]
_tun = {ri for ri in _sv if any("is_tunnel" in f["values"] for f in rows[ri][3] or [])}   # túnel: âncora fixa
_off = {}; _o = 0
for ri in _sv:
    _off[ri] = _o; _o += len(RG[ri][2])
_Y = np.concatenate([RG[ri][2] for ri in _sv]).astype(np.float64); _Y0s = _Y.copy()
_BR = np.concatenate([RG[ri][3] for ri in _sv])
_PX = np.concatenate([RG[ri][1] for ri in _sv])
_first = np.array([_off[ri] for ri in _sv]); _last = _first + np.array([len(RG[ri][2]) for ri in _sv]) - 1
_inner = np.ones(len(_Y), bool); _inner[_first] = _inner[_last] = False
_tl_ = shapely.STRtree([shapely.LineString(RG[ri][1]) for ri in _sv])
_hw = np.array([WID[ri] / 2 for ri in _sv])
_rid = np.repeat(np.arange(len(_sv)), [len(RG[ri][2]) for ri in _sv])
_pin = np.zeros(len(_Y), bool)                                     # trincheira rebaixada: não é puxada
for ri in _sv:
    if ri in TDN:
        _pin[_off[ri]:_off[ri] + len(RG[ri][2])] = TDN[ri]
    if ri in _tun:
        _pin[_off[ri]:_off[ri] + len(RG[ri][2])] = True
_ok = ~_BR
_ia, _jb = _tl_.query(shapely.points(_PX[_ok]), predicate="dwithin", distance=float(_hw.max()))
_ia = np.nonzero(_ok)[0][_ia]
_k = _rid[_ia] != _jb; _ia, _jb = _ia[_k], _jb[_k]
_ls = np.array([shapely.LineString(RG[ri][1]) for ri in _sv], dtype=object)
_dd = shapely.distance(shapely.points(_PX[_ia]), _ls[_jb])
_k = _dd < _hw[_jb] - 0.3; _ia, _jb = _ia[_k], _jb[_k]
_sp = shapely.line_locate_point(_ls[_jb], shapely.points(_PX[_ia]))
_T0, _T1, _TW = [], [], []
for ia_, jb_, sp_ in zip(_ia, _jb, _sp):
    rj_ = _sv[jb_]; S_ = SS[rj_]; q_ = int(np.clip(np.searchsorted(S_, sp_), 1, len(S_) - 1))
    t_ = (sp_ - S_[q_ - 1]) / max(S_[q_] - S_[q_ - 1], 1e-6)
    _T0.append(_off[rj_] + q_ - 1); _T1.append(_off[rj_] + q_); _TW.append(min(max(t_, 0), 1))
_T0, _T1, _TW = np.array(_T0, int), np.array(_T1, int), np.array(_TW)
_yb = _Y[_T0] * (1 - _TW) + _Y[_T1] * _TW
_k = (np.abs(_Y[_ia] - _yb) < np.where(_inner[_ia], 1.5, 3.0)) & ~((_BR[_T0] | _BR[_T1]) & (np.abs(_Y[_ia] - _yb) > 0.3)) & ~(_pin[_ia] ^ _pin[_T0])   # ponte só onde já encosta
_ia, _T0, _T1, _TW = _ia[_k], _T0[_k], _T1[_k], _TW[_k]
# pistas encostadas (pista dupla, ramo ao lado): desnível máximo 0,1 m + 1:4 no vão entre elas (Street View: ilha baixa
# com meio-fio/defensa, nunca parede entre duas pistas vizinhas)
_ga = float(_hw.max()) * 2 + 4.0
_aa, _ab = _tl_.query(shapely.points(_PX), predicate="dwithin", distance=_ga)
_k = _rid[_aa] != _ab; _aa, _ab = _aa[_k], _ab[_k]
_ad = shapely.distance(shapely.points(_PX[_aa]), _ls[_ab])
_gap = _ad - _hw[_rid[_aa]] - _hw[_ab]
_k = (_ad >= _hw[_ab] - 0.3) & (_gap < 4.0); _aa, _ab, _ad, _gap = _aa[_k], _ab[_k], _ad[_k], _gap[_k]
_asp = shapely.line_locate_point(_ls[_ab], shapely.points(_PX[_aa]))
_A0 = np.zeros(len(_aa), int); _A1 = np.zeros(len(_aa), int); _AW = np.zeros(len(_aa))
for q, (jb_, sp_) in enumerate(zip(_ab, _asp)):
    rj_ = _sv[jb_]; S_ = SS[rj_]; q_ = int(np.clip(np.searchsorted(S_, sp_), 1, len(S_) - 1))
    _A0[q] = _off[rj_] + q_ - 1; _A1[q] = _off[rj_] + q_; _AW[q] = min(max((sp_ - S_[q_ - 1]) / max(S_[q_] - S_[q_ - 1], 1e-6), 0), 1)
_k = ~(_BR[_aa] | _BR[_A0] | _BR[_A1]) & ~(_pin[_aa] ^ _pin[_A0]) & (np.abs(_Y0s[_aa] - (_Y0s[_A0] * (1 - _AW) + _Y0s[_A1] * _AW)) < 2.5)
_aa, _A0, _A1, _AW, _gap = _aa[_k], _A0[_k], _A1[_k], _AW[_k], _gap[_k]
_als = 0.1 + 0.25 * np.maximum(_gap, 0)
def _adj_step(f_=0.5):                                              # só o excesso acima do permitido é puxado
    yb_ = _Y[_A0] * (1 - _AW) + _Y[_A1] * _AW; d_ = _Y[_aa] - yb_
    ex_ = np.sign(d_) * np.maximum(np.abs(d_) - _als, 0) * 0.5 * f_
    acc_ = np.zeros(len(_Y)); cnt_ = np.zeros(len(_Y))
    np.add.at(acc_, _aa, -ex_); np.add.at(cnt_, _aa, 1)
    np.add.at(acc_, _A0, ex_ * (1 - _AW)); np.add.at(cnt_, _A0, 1 - _AW)
    np.add.at(acc_, _A1, ex_ * _AW); np.add.at(cnt_, _A1, _AW)
    m_ = (cnt_ > 0) & _free
    _Y[m_] += acc_[m_] / np.maximum(cnt_[m_], 1)
_CN = []                                                            # pontas no mesmo nó
for _cid, _lst in CONN.items():
    _e = [_off[ri] + (0 if at < 0.02 else len(RG[ri][2]) - 1) for ri, at in _lst if ri in _off and (at < 0.02 or at > 0.98)]
    if len(_e) >= 2 and np.ptp(_Y[_e]) < (1.5 if _BR[_e].any() else 3):   # cabeceira de ponte entra se já quase casa
        _CN.append(_e)
for _e in _CN:                                                      # nó com ponte: cabeceira fica na cota original
    if any(_BR[_off[_sv[_rid[q]]]:_last[_rid[q]] + 1].any() for q in _e):
        _Y[_e] = _Y0s[_e].mean(); _pin[_e] = True
_cn_i = np.concatenate([np.array(e) for e in _CN]) if _CN else np.zeros(0, int)
_cn_g = np.concatenate([np.full(len(e), q) for q, e in enumerate(_CN)]) if _CN else np.zeros(0, int)
_RQ = []                                                            # vão livre mínimo das pontes (cota mínima por ponto)
for ri, v in REQ.items():
    if ri in _off:
        for sc_, req_ in v:
            q_ = int(np.argmin(np.abs(SS[ri] - sc_))); _RQ.append((_off[ri] + q_, req_))
_RQi = np.array([q for q, _ in _RQ], int); _RQv = np.array([v for _, v in _RQ])
_pin |= _BR                                                         # tabuleiro de ponte é rígido (vão livre, pilares)
_k = ~_pin[_RQi] if len(_RQi) else np.zeros(0, bool)                # vão livre já está no tabuleiro reto (_deck)
_RQi, _RQv = _RQi[_k], _RQv[_k]
_free = ~_pin
def _nodemean():                                                    # média do nó; ponta fixa (túnel, trincheira) manda
    w_ = np.where(_pin[_cn_i], 1e3, 1.0)
    return np.bincount(_cn_g, _Y[_cn_i] * w_) / np.bincount(_cn_g, w_)
for _it in range(400):                                            # ~400 passos: ajuste espalha por ~40 m (rampa suave)
    # sobreposição: os dois lados vão para a média
    _yb = _Y[_T0] * (1 - _TW) + _Y[_T1] * _TW; _d = (_yb - _Y[_ia]) * 0.5
    _acc = np.zeros(len(_Y)); _cnt = np.zeros(len(_Y))
    np.add.at(_acc, _ia, _d); np.add.at(_cnt, _ia, 1)
    np.add.at(_acc, _T0, -_d * (1 - _TW)); np.add.at(_cnt, _T0, 1 - _TW)
    np.add.at(_acc, _T1, -_d * _TW); np.add.at(_cnt, _T1, _TW)
    _m = (_cnt > 0) & _free
    _Y[_m] += 0.7 * _acc[_m] / np.maximum(_cnt[_m], 1)
    _adj_step()
    # nó: média
    if len(_cn_i):
        _gm = _nodemean()
        _Y[_cn_i] = np.where(_free[_cn_i], _gm[_cn_g], _Y[_cn_i])
    # correção lisa (laplaciano da correção) e âncora fraca
    _D = _Y - _Y0s                                                  # só a correção se espalha (perfil original mantido)
    _lp = np.zeros(len(_Y)); _lp[1:-1] = (_D[:-2] + _D[2:]) / 2 - _D[1:-1]
    _m = _inner & _free
    _Y[_m] += 0.35 * _lp[_m] - 0.003 * _D[_m]
    if len(_RQi):
        _Y[_RQi] = np.maximum(_Y[_RQi], _RQv)
# a correção não inclina mais que 6% ao longo da pista (sem rampa curta e íngreme entre nós próximos)
for _q in range(2):
    _D = _Y - _Y0s
    for ri in _sv:
        o_, n_ = _off[ri], len(RG[ri][2]); d_ = _D[o_:o_ + n_]; ds_ = np.diff(SS[ri]) * 0.06
        for i_ in range(1, n_):
            d_[i_] = min(max(d_[i_], d_[i_ - 1] - ds_[i_ - 1]), d_[i_ - 1] + ds_[i_ - 1])
        for i_ in range(n_ - 2, -1, -1):
            d_[i_] = min(max(d_[i_], d_[i_ + 1] - ds_[i_]), d_[i_ + 1] + ds_[i_])
        _Y[o_:o_ + n_] = np.where(_pin[o_:o_ + n_], _Y[o_:o_ + n_], _Y0s[o_:o_ + n_] + d_)
    if len(_cn_i):                                                  # nós de novo (o limite pode separar pontas)
        _gm = _nodemean()
        _Y[_cn_i] = np.where(_free[_cn_i], _gm[_cn_g], _Y[_cn_i])
# inclinação máxima por classe (relevo de 30 m dá rampas de 20-30% em trechos curtos): o excesso de cada trecho é
# dividido entre as duas pontas, na rede inteira (nós compartilhados), até convergir
_gl = np.array([0.06 if RG[ri][4] in ("motorway", "trunk") else 0.10 if RG[ri][4] in ("primary", "secondary") else 0.16 for ri in _sv])
_sg0 = np.nonzero(_inner[:-1] | (np.r_[_rid[1:] == _rid[:-1]]))[0]
_sg0 = _sg0[_rid[_sg0] == _rid[_sg0 + 1]]
_sgd = np.hypot(*(_PX[_sg0 + 1] - _PX[_sg0]).T)
_g40 = np.zeros(len(_Y))                                            # rampa regional (±20 m): ladeira longa de verdade fica
for ri in _sv:
    o_, n_ = _off[ri], len(RG[ri][2]); S_ = SS[ri]; y_ = _Y[o_:o_ + n_]
    a_ = np.clip(S_ - 20, 0, S_[-1]); b_ = np.clip(S_ + 20, 0, S_[-1])
    _g40[o_:o_ + n_] = np.abs(np.interp(b_, S_, y_) - np.interp(a_, S_, y_)) / np.maximum(b_ - a_, 8)
_sgl = np.maximum(_gl[_rid[_sg0]], 1.1 * np.minimum(_g40[_sg0], _g40[_sg0 + 1])) * _sgd
_sgk = ~(_BR[_sg0] | _BR[_sg0 + 1])
_sg0, _sgl = _sg0[_sgk], _sgl[_sgk]
for _it in range(300):
    _dd = _Y[_sg0 + 1] - _Y[_sg0]; _ex = np.abs(_dd) - _sgl
    _bad = _ex > 0.005
    _mv = np.where(_bad, np.sign(_dd) * _ex * 0.25, 0)
    _acc = np.zeros(len(_Y)); np.add.at(_acc, _sg0, _mv); np.add.at(_acc, _sg0 + 1, -_mv)
    _Y = np.where(_free, _Y + _acc, _Y)
    _yb = _Y[_T0] * (1 - _TW) + _Y[_T1] * _TW; _d = (_yb - _Y[_ia]) * 0.5   # sobreposições continuam casadas
    _acc = np.zeros(len(_Y)); _cnt = np.zeros(len(_Y))
    np.add.at(_acc, _ia, _d); np.add.at(_cnt, _ia, 1)
    np.add.at(_acc, _T0, -_d * (1 - _TW)); np.add.at(_cnt, _T0, 1 - _TW)
    np.add.at(_acc, _T1, -_d * _TW); np.add.at(_cnt, _T1, _TW)
    _m = (_cnt > 0) & _free
    _Y[_m] += 0.7 * _acc[_m] / np.maximum(_cnt[_m], 1)
    _adj_step()
    if len(_cn_i):
        _gm = _nodemean()
        _Y[_cn_i] = np.where(_free[_cn_i], _gm[_cn_g], _Y[_cn_i])
    if len(_RQi):
        _Y[_RQi] = np.maximum(_Y[_RQi], _RQv)
_ex = np.abs(_Y[_sg0 + 1] - _Y[_sg0]) - _sgl
log("rampa máxima por classe: iterações", _it + 1, "trechos ainda acima", int((_ex > 0.05).sum()))
_dY = _Y - _Y0s
_yb = _Y[_T0] * (1 - _TW) + _Y[_T1] * _TW
for ri in _sv:
    RG[ri][2][:] = _Y[_off[ri]:_off[ri] + len(RG[ri][2])]
_yb2 = _Y[_A0] * (1 - _AW) + _Y[_A1] * _AW
log("pistas encostadas:", len(_aa), "pontos; acima do desnível permitido +0,3 m:", int((np.abs(_Y[_aa] - _yb2) > _als + 0.3).sum()))
log("junções em desnível: pares sobrepostos", len(_ia), "nós", len(_CN), "ajuste máx", round(float(np.abs(_dY).max()), 2),
    "médio", round(float(np.abs(_dY).mean()), 3), "desnível restante >0,15 m", int((np.abs(_yb - _Y[_ia]) > 0.15).sum()))
# rampa constante vista no Street View (vias.json "rampa_ate", "rampa_por"): ao longo da polilinha, a via de mesmo nome e
# classe (a até 10 m dela) fica com cota linear entre a do primeiro e a do último ponto
for nm_, cl_, PL_, cz_ in VRMP.values():
    _hit = []
    for ri in RG:
        if rows[ri][5] != nm_ or RG[ri][4] != cl_:
            continue
        _p = RG[ri][1]; _d = shapely.distance(shapely.points(_p[:, 0], _p[:, 1]), PL_)
        for k_ in np.nonzero(_d < 10.0)[0]:
            _hit.append((PL_.project(shapely.Point(_p[k_])), ri, k_))
    if len(_hit) < 3:
        log("vias.json: rampa sem via", nm_); continue
    _hit.sort(); ya_, yb_ = RG[_hit[0][1]][2][_hit[0][2]], RG[_hit[-1][1]][2][_hit[-1][2]]
    t0_, t1_ = _hit[0][0], _hit[-1][0]
    if cz_:                                                         # cotas por vértice (None: interpola; nas pontas, a do mapa)
        _tv = [PL_.project(shapely.Point(c_)) for c_ in PL_.coords]
        cz_ = [ya_ if (c_ is None and i_ == 0) else yb_ if (c_ is None and i_ == len(cz_) - 1) else c_ for i_, c_ in enumerate(cz_)]
        _k = [i_ for i_, c_ in enumerate(cz_) if c_ is not None]
        _tv = np.array(_tv)[_k]; _cv = np.array([cz_[i_] for i_ in _k], float)
    for t_, ri, k_ in _hit:
        RG[ri][2][k_] = float(np.interp(t_, _tv, _cv)) if cz_ else ya_ + (yb_ - ya_) * (t_ - t0_) / max(t1_ - t0_, 1e-6)
log("vias.json: rampas constantes", len(VRMP))
_rk = {"motorway": 0, "trunk": 1, "primary": 2, "secondary": 3, "tertiary": 4}
for _lst in CONN.values():                                           # bifurcação qualquer: a via menor fica no nível da maior enquanto as duas se sobrepõem
    _e = [(ri, 0 if at < 0.02 else -1) for ri, at in _lst if ri in RG and fam(RG[ri][4]) == "drive" and (at < 0.02 or at > 0.98) and len(RG[ri][2]) > 5]
    _dv = []
    for ri, k in _e:
        q_ = int(np.argmin(np.abs((SS[ri] if k == 0 else SS[ri][-1] - SS[ri]) - 12))); v_ = RG[ri][1][q_] - RG[ri][1][k]; _dv.append(v_ / (np.hypot(*v_) or 1))
    for a_ in range(len(_e)):
        for b_ in range(len(_e)):
            ra, rb = _e[a_][0], _e[b_][0]
            if ra == rb or float(np.dot(_dv[a_], _dv[b_])) < 0.77 or any(x_[0] == _e[a_][1] for x_ in LNKEND.get(ra, [])):
                continue
            if (_rk.get(RG[ra][4], 5) + (ra in ISLNK) * 0.5, -WID[ra], ra) > (_rk.get(RG[rb][4], 5) + (rb in ISLNK) * 0.5, -WID[rb], rb):
                LNKEND.setdefault(ra, []).append((_e[a_][1], rb))
_ngl = 0
for ri, es in LNKEND.items():                                        # alça no nível da via enquanto abre; só depois sobe/desce
    if ri not in RG:
        continue
    for e_, rj in es:
        if rj not in RG:
            continue
        _lj = shapely.LineString(RG[rj][1]); _sr = SS[ri] if e_ == 0 else SS[ri][-1] - SS[ri]
        _dm = shapely.distance(shapely.points(RG[ri][1]), _lj); _jt = _dm < (WID[ri] + WID[rj]) / 2 - 0.3
        _hd = 14.0
        for k in np.argsort(_sr):                                    # até onde as duas pistas ainda se sobrepõem
            if _sr[k] > 60 or (_sr[k] > 14 and not _jt[k]):
                break
            _hd = max(_hd, float(_sr[k]))
        # alça encostada na principal depois da sobreposição (vão < 0,5 m): no real é o mesmo nível com zebrado; subir ali virava
        # muro solto entre as duas. Só se o trecho encostado inteiro couber (desnível < 2,9 m, sem ponte nem vão livre a respeitar)
        _o = np.argsort(_sr); _nn = np.interp(shapely.line_locate_point(_lj, shapely.points(RG[ri][1])), SS[rj], RG[rj][2]) - RG[ri][2]
        _f = (_sr[_o] > _hd) & (_dm[_o] >= (WID[ri] + WID[rj]) / 2 + 0.5); _ge = float(_sr[_o][np.argmax(_f)]) if _f.any() else 1e9
        _gz = _sr <= _ge; _bl = 26.0; _mx = 2.5
        if ri in ISLNK and _hd + 10 < _ge < 95 and 1.0 < abs(_nn[_gz]).max() < 2.9 and ri not in REQ and SS[ri][-1] > _ge + 45 and not RG[ri][3][_sr < _ge + 90].any():
            _hd = _ge; _mx = 2.9; _bl = float(np.clip(30 * abs(_nn[_gz]).max(), 26, SS[ri][-1] - _ge - 10)); _ngl += 1
        if ri not in ISLNK and not (np.abs(np.interp(shapely.line_locate_point(_lj, shapely.points(RG[ri][1])), SS[rj], RG[rj][2]) - RG[ri][2])[(_sr <= _hd) & _jt] > 0.5).any():
            continue
        _eu = 0.0
        for k in np.argsort(_sr):
            if _sr[k] >= _hd + _bl:
                break
            P_ = shapely.Point(RG[ri][1][k]); w_ = 1.0 if _sr[k] < _hd else 0.5 * (1 + np.cos(np.pi * (_sr[k] - _hd) / _bl))
            w_ *= float(np.clip((SS[ri][-1] - _sr[k]) / 10, 0, 1))      # a outra ponta não mexe
            if _sr[k] <= _hd and _lj.distance(P_) < WID[rj] / 2 + WID[ri] + 1:
                _n = float(np.interp(_lj.project(P_), SS[rj], RG[rj][2])) - RG[ri][2][k]
                _eu = _n if abs(_n) < _mx else _eu
            RG[ri][2][k] += w_ * _eu                                  # depois de separar: a última diferença, diluída (sem degrau)
log("alças encostadas mantidas no nível da principal", _ngl)
for ri, l_ in VSOL.items():
    la_ = to_lonlat(RG[ri][1][:, 0], RG[ri][1][:, 1])[1]; RG[ri][3][(la_ >= l_[0]) & (la_ <= l_[1])] = False; LIFT.setdefault(ri, None)
for ri, (line, pts, y, br, cls, L, t) in RG.items():               # pista erguida recalculada com a cota final
    if ri in LIFT or (ri in _off and len(y) >= 5):
        up = (~br) & (y > ground(pts[:, 0], pts[:, 1]) + 0.3 + 1.2)
        if up.any():
            LIFT[ri] = up
        else:
            LIFT.pop(ri, None)
log("pistas gêmeas em ponte", len(MED), "pares;", sum(len(l) for _, _, l in MED), "pontos")
# emenda de larguras diferentes: a via mais estreita começa com a largura da mais larga e afina em 30 m, em fatias curtas (cada
# fatia é uma via própria: calçada, defensa, terreno e pintura acompanham). Só onde uma segue reto na outra, sem rua cruzando.
_PAI, CUT, _cz, _nd = {}, {}, {}, {}
_mp = {r_ for a_, b_, _l in MED for r_ in (a_, b_)} | set(TWIN)
for ri in RG:
    if RG[ri][4] in RW and fam(RG[ri][4]) == "drive" and RG[ri][4] != "service":
        for c_ in rows[ri][8] or []: _nd.setdefault(c_["connector_id"], []).append((ri, c_["at"]))
def _pd(ri, e_):
    k_ = int(np.argmin(np.abs((SS[ri] if e_ == 0 else SS[ri][-1] - SS[ri]) - 15))); v_ = RG[ri][1][k_] - RG[ri][1][e_]; return v_ / (np.hypot(*v_) or 1)
def _pode(ri, e_):
    s_ = SS[ri] if e_ == 0 else SS[ri][-1] - SS[ri]
    return s_[-1 if e_ == 0 else 0] >= 12 and ri not in _mp and e_ not in _cz.get(ri, {}) and not RG[ri][3][s_ < 34].any() and not any("is_tunnel" in f["values"] for f in rows[ri][3] or [])
for _l in _nd.values():
    if len(_l) < 2 or any(0.02 < a_ < 0.98 for _, a_ in _l): continue
    _l = [(ri, 0 if a_ < 0.5 else -1) for ri, a_ in _l]; _dv = [_pd(*q_) for q_ in _l]
    _pr = [(float(_dv[i_] @ _dv[j_]), i_, j_) for i_ in range(len(_l)) for j_ in range(i_) if len(_l) == 2 or not {_l[i_][0], _l[j_][0]} & ISLNK]
    if not _pr or min(_pr)[0] > -0.94: continue
    _, i_, j_ = min(_pr); (rn, en), (rw, ew) = sorted((_l[i_], _l[j_]), key=lambda q_: WID[q_[0]]); dw_ = WID[rw] - WID[rn]
    if dw_ < 0.8 or any(abs(float(v_ @ _dv[i_])) < 0.8 for v_ in _dv) or abs(RG[rn][2][en] - RG[rw][2][ew]) > 0.5: continue
    if _pode(rn, en): _cz.setdefault(rn, {})[en] = WID[rw]
    elif _pode(rw, ew): _cz.setdefault(rw, {})[ew] = WID[rn]
for ri, cs_ in _cz.items():
    line, pts, y, br, cls, L, t = RG[ri]; S_ = SS[ri].copy(); T_ = S_[-1]; w0_ = WID[ri]; lf_ = LIFT.get(ri); tt_ = min(30.0, 0.45 * T_)
    def _fatia(a_, b_, fino):
        s_ = np.unique(np.r_[a_, S_[(S_ > a_ + 0.3) & (S_ < b_ - 0.3)] if not fino else np.linspace(a_, b_, 4), b_]); q_ = np.abs(S_[None, :] - s_[:, None]).argmin(1)
        P_ = np.column_stack([np.interp(s_, S_, pts[:, 0]), np.interp(s_, S_, pts[:, 1])])
        return (shapely.LineString(P_), P_, np.interp(s_, S_, y), br[q_], cls, b_ - a_, s_ / T_), None if lf_ is None else lf_[q_]
    a0, b0 = (tt_ if 0 in cs_ else 0.0), (T_ - tt_ if -1 in cs_ else T_)
    for e_, wo_ in cs_.items():
        n_ = max(3, int(np.ceil(abs(wo_ - w0_) / 0.35)))
        for k_ in range(n_):
            u0, u1 = tt_ * k_ / n_, tt_ * (k_ + 1) / n_; nv_ = len(rows); rows.append((rows[ri][0], "road", rows[ri][2], None, [{"value": round(wo_ + (w0_ - wo_) * (k_ + 0.5) / n_, 2)}], rows[ri][5], rows[ri][6], None, []))
            RG[nv_], l_ = _fatia(u0, u1, True) if e_ == 0 else _fatia(T_ - u1, T_ - u0, True)
            if l_ is not None and l_.any(): LIFT[nv_] = l_
            WID[nv_] = rows[nv_][4][0]["value"]; SS[nv_] = np.r_[0, np.cumsum(np.hypot(*np.diff(RG[nv_][1], axis=0).T))]; _PAI[nv_] = (ri, e_)
            CUT[nv_] = (e_ == -1 or k_ > 0, e_ == 0 or k_ > 0)       # emenda interna: não é ponta de rua
            for d_ in (VSW, VLAT, VFL, TRINCH):
                if ri in d_: d_[nv_] = d_[ri]
            for d_ in (VAT, ISLNK):
                if ri in d_: d_.add(nv_)
    RG[ri], l_ = _fatia(a0, b0, False); SS[ri] = np.r_[0, np.cumsum(np.hypot(*np.diff(RG[ri][1], axis=0).T))]; CUT[ri] = (0 in cs_, -1 in cs_)
    if l_ is not None:
        if l_.any(): LIFT[ri] = l_
        else: LIFT.pop(ri, None)
    r_ = list(rows[ri]); r_[8] = [{**c_, "at": float(np.clip((c_["at"] * T_ - a0) / (b0 - a0), 0, 1))} for c_ in r_[8] or []]; rows[ri] = tuple(r_)
log("emendas de largura suavizadas", sum(len(v_) for v_ in _cz.values()), "fatias", len(_PAI))
_m3r = np.array([ri for ri in RG if fam(RG[ri][4]) == "drive"]); _m3l = np.array([shapely.LineString(RG[ri][1]) for ri in _m3r]); _m3t = shapely.STRtree(_m3l)
def _between(ra, ia, rb, ib):                                        # há uma terceira pista entre as duas? (alça que nasce dentro da avenida x pista do outro lado)
    a_, b_ = RG[ra][1][ia], RG[rb][1][ib]; d_ = b_ - a_; l_ = float(np.hypot(*d_)) or 1.0; u_ = d_ / l_
    e0, e1 = WID[ra] / 2, l_ - WID[rb] / 2; y_ = RG[ra][2][ia]
    for P_, j in [(P_, j) for f_ in (0.1, 0.5, 0.9) for P_ in [shapely.Point(*(a_ + u_ * (e0 + (e1 - e0) * f_)))] for j in _m3t.query(P_, predicate="dwithin", distance=9)]:
        rj = int(_m3r[j])
        if rj in (ra, rb) or _m3l[j].distance(P_) > WID[rj] / 2 - 0.5:
            continue
        s_ = _m3l[j].project(P_)
        if 0.5 < s_ < _m3l[j].length - 0.5 and abs(float(np.interp(s_, SS[rj], RG[rj][2])) - y_) < 1.5:
            return True
    return False
MEDS = []                                                           # laje do meio, em trechos contínuos
for ra, rb, lst in MED:
    seg = []
    _da = np.gradient(RG[ra][1], axis=0); _da /= np.maximum(np.hypot(_da[:, 0], _da[:, 1]), 1e-6)[:, None]
    lst = [(i_, j_) for i_, j_ in lst if abs(float(np.dot(RG[rb][1][j_] - RG[ra][1][i_], _da[i_]))) < 2.4 and not _between(ra, i_, rb, j_)]   # fora de esquadro (a outra pista já acabou): laje em leque, só lâmina
    for ia, ib in lst + [(None, None)]:
        if seg and (ia is None or ia != seg[-1][0] + 1):
            if len(seg) == 1:                                       # amostra só: estende até o ponto vizinho (senão borda aberta sem laje)
                for ja in (seg[0][0] + 1, seg[0][0] - 1):
                    if 0 <= ja < len(RG[ra][1]):
                        jb = int(np.argmin(np.hypot(RG[rb][1][:, 0] - RG[ra][1][ja, 0], RG[rb][1][:, 1] - RG[ra][1][ja, 1])))
                        if jb != seg[0][1] and abs(float(np.dot(RG[rb][1][jb] - RG[ra][1][ja], _da[ja]))) < 2.4:   # em leque não: a borda fica com mureta
                            seg = sorted(seg + [(ja, jb)]); break
            if len(seg) >= 2:
                MEDS.append((ra, rb, seg))
            seg = []
        if ia is not None:
            seg.append((ia, ib))
_cov = {(ra, i_) for ra, rb, seg in MEDS for i_, _ in seg} | {(rb, j_) for ra, rb, seg in MEDS for _, j_ in seg}
for ri, arr in TWIN.items():                                         # borda interna só abre onde há laje do meio
    for i_ in np.nonzero(arr)[0]:
        if (ri, int(i_)) not in _cov:
            arr[i_] = 0
_BMALL = []; _BMKEY = []; _BMNJ = []
def _oneway(ri):
    return any(a["access_type"] == "denied" and a["when"] and a["when"]["heading"] == "backward" and not a["when"]["mode"] for a in (rows[ri][6] or []))
for ra, rb, seg in MEDS:
    A, Bp = RG[ra][1], RG[rb][1]
    da = np.gradient(A, axis=0); da /= np.maximum(np.hypot(da[:, 0], da[:, 1]), 1e-6)[:, None]
    db = np.gradient(Bp, axis=0); db /= np.maximum(np.hypot(db[:, 0], db[:, 1]), 1e-6)[:, None]
    link_ = ra in ISLNK or rb in ISLNK; ow_ = _oneway(ra) and _oneway(rb)
    flat = []; nj = []; dk = []
    for ia, ib in seg:
        op_ = ow_ and float(np.dot(da[ia], db[ib])) < 0               # mãos opostas: sempre há mureta no meio
        nj.append(op_ or (not link_ and float(np.hypot(*(Bp[ib] - A[ia]))) - WID[ra] / 2 - WID[rb] / 2 > 1.5))   # mesma mão: só com canteiro; alça: saída aberta
        dk.append(bool(RG[ra][3][ia] or RG[rb][3][ib]))               # sobre ponte: asfalto + New Jersey; em aterro: grama (+ defensa entre mãos opostas)
        nj[-1] = (0 if nj[-1] else 1) if dk[-1] else (2 if op_ else 3 if nj[-1] else 1)
        nlx, nlz = da[ia, 1], -da[ia, 0]
        sd = 1 if (Bp[ib, 0] - A[ia, 0]) * nlx + (Bp[ib, 1] - A[ia, 1]) * nlz > 0 else -1
        ha, hb = WID[ra] / 2, WID[rb] / 2
        ea = (A[ia, 0] + nlx * sd * ha, A[ia, 1] + nlz * sd * ha); eb = (Bp[ib, 0] - nlx * sd * hb, Bp[ib, 1] - nlz * sd * hb)
        flat += [r1(ea[0]), round(float(RG[ra][2][ia]), 2), r1(ea[1]), r1(eb[0]), round(float(RG[rb][2][ib]), 2), r1(eb[1])]
    ia0 = seg[0][0]
    _BMALL.append(flat); _BMNJ.append(nj); _BMKEY.append(f"{int((A[ia0, 0] - GX0) // CH)}_{int((A[ia0, 1] - GZ0) // CH)}")
_tj = lambda a, b: a if a == b else 1 if min(a, b) < 2 and max(a, b) == 1 else max(a, b)   # tipo do trecho: 0 New Jersey, 1 só piso, 2 grama + defensa, 3 só grama (zeros no fim do registro)
for _f, nj, _k in zip(_BMALL, _BMNJ, _BMKEY):                         # parte onde a mureta começa/acaba; trecho sem mureta leva um 0 no fim (tamanho 6n+1)
    _e0, _e1 = np.array([_f[0] + _f[3], _f[2] + _f[5]]) / 2, np.array([_f[-6] + _f[-3], _f[-4] + _f[-1]]) / 2
    if np.hypot(*(_e1 - _e0)) < 8 and not any(_g is not _f and min(np.hypot((_g[a] + _g[a + 3]) / 2 - e_[0], (_g[a + 2] + _g[a + 5]) / 2 - e_[1]) for a in (0, len(_g) - 6) for e_ in (_e0, _e1)) < 3 for _g in _BMALL):
        nj[:] = [1 if q_ < 2 else 3 for q_ in nj]                                     # toco de mureta solto no bico: só o piso
    i0 = 0
    for i in range(1, len(nj)):
        if i == len(nj) - 1 or _tj(nj[i], nj[i + 1]) != _tj(nj[i0], nj[i0 + 1]):
            chunks.setdefault(_k, {"b": [], "r": []}).setdefault("bm", []).append(_f[i0 * 6:(i + 1) * 6] + [0] * _tj(nj[i0], nj[i0 + 1])); i0 = i
# lajes do meio vizinhas (a via troca de trecho no meio do canteiro): ponte de ligação entre a ponta de uma e a da outra
_ends = []
def _mid(p_):
    return np.array([(p_[0] + p_[3]) / 2, (p_[2] + p_[5]) / 2])
for _f, _n in zip(_BMALL, _BMNJ):
    for _p, _q, _nn in ((_f[:6], _f[6:12], _n[0]), (_f[-6:], _f[-12:-6], _n[-1])):
        _ends.append((_p, _f, _nn, _mid(_p), _mid(_p) - _mid(_q)))    # o último: rumo para fora da laje
_nbl = 0; _lk = set()
for _i, (_p, _fa, _na, _m1, _o1) in enumerate(_ends):                # só ponta solta, só para fora, só até a mais próxima
    best = None
    for _j, (_q, _fb, _nb, _m2, _o2) in enumerate(_ends):
        _dm = _m2 - _m1; _d = float(np.hypot(*_dm))
        if _fa is _fb or _d > 10 or abs(_p[1] - _q[1]) > 1.5 or float(np.dot(_o1, _o2)) >= 0:
            continue
        if _d < 0.5:                                                 # já continua noutra laje
            best = None; break
        if float(np.dot(_o1, _dm)) > 0 and (best is None or _d < best[0]):
            best = (_d, _j)
    if best is None or (best[1], _i) in _lk:
        continue
    _lk.add((_i, best[1])); _q, _fb, _nb, _m2, _o2 = _ends[best[1]]
    if any(_m3l[j].distance(P_) < WID[int(_m3r[j])] / 2 - 0.5 and abs(float(np.interp(_m3l[j].project(P_), SS[int(_m3r[j])], RG[int(_m3r[j])][2])) - _p[1]) < 1.5
           for P_ in [shapely.Point(_m1 + (_m2 - _m1) * t_) for t_ in (0.25, 0.5, 0.75)] for j in _m3t.query(P_, predicate="dwithin", distance=9)):
        continue
    _q2 = _q if math.hypot(_p[0] - _q[0], _p[2] - _q[2]) <= math.hypot(_p[0] - _q[3], _p[2] - _q[5]) else _q[3:] + _q[:3]
    chunks.setdefault(f"{int((_m1[0] - GX0) // CH)}_{int((_m1[1] - GZ0) // CH)}", {"b": [], "r": []}).setdefault("bm", []).append(list(_p) + list(_q2) + [0] * _tj(_na, _nb)); _nbl += 1
log("lajes do meio ligadas", _nbl)
# ponta de laje onde os tabuleiros se separam: mureta no que sobra aberto à frente (cidade toda à vista: no cliente a divisa de chunk enganava)
_slb = [f for c_ in chunks.values() for f in c_.get("bm", [])]
_spl = []
for f in _slb:
    for k in range(0, len(f) // 6 * 6 - 6, 6):
        _spl.append((shapely.Polygon([(f[k], f[k + 2]), (f[k + 6], f[k + 8]), (f[k + 9], f[k + 11]), (f[k + 3], f[k + 5])]).buffer(0.05), f[k + 1]))
_spt = shapely.STRtree([q_[0] for q_ in _spl])
def _piso(x, z, y):
    P_ = shapely.Point(x, z)
    if any(abs(_spl[j][1] - y) < 1.5 for j in _spt.query(P_, predicate="intersects")):
        return True
    for j in _m3t.query(P_, predicate="dwithin", distance=9):
        rj = int(_m3r[j]); s_ = _m3l[j].project(P_)
        if _m3l[j].distance(P_) < WID[rj] / 2 + 0.05 and (0.01 < s_ < _m3l[j].length - 0.01 or _m3l[j].distance(P_) < 0.7) and abs(float(np.interp(s_, SS[rj], RG[rj][2])) - y) < 1.5:
            return True
    return False
_nbc = 0
def _em_ponte(x, z):
    P_ = shapely.Point(x, z)
    return any(RG[int(_m3r[j])][3][min(int(np.searchsorted(SS[int(_m3r[j])], _m3l[j].project(P_))), len(SS[int(_m3r[j])]) - 1)] for j in _m3t.query(P_, predicate="dwithin", distance=9))
for _k, c_ in list(chunks.items()):
    for f in c_.get("bm", []):
        if len(f) % 6 > 1:                                        # canteiro de grama em aterro: acaba no chão, sem fecho
            continue
        m_ = len(f) // 6
        for p_, q_ in ((f[:6], f[6:12]), (f[(m_ - 1) * 6:m_ * 6], f[(m_ - 2) * 6:(m_ - 1) * 6])):
            A_, B_ = np.array([p_[0], p_[2]]), np.array([p_[3], p_[5]]); gp_ = float(np.hypot(*(B_ - A_)))
            if gp_ < 0.4 or not _em_ponte(*((A_ + B_) / 2)):
                continue
            o_ = (A_ + B_) / 2 - (np.array([q_[0], q_[2]]) + np.array([q_[3], q_[5]])) / 2
            if np.hypot(*o_) < 0.3:
                continue
            v_ = (B_ - A_) / gp_; n_ = np.array([v_[1], -v_[0]]); n_ = n_ if np.dot(n_, o_) > 0 else -n_
            ts = np.arange(-2.0, gp_ + 2.01, 0.2); y_ = (p_[1] + p_[4]) / 2
            fr = np.array([not _piso(*(A_ + v_ * t_ + n_ * 0.6), y_) and _piso(*(A_ + v_ * t_ - n_ * 0.3), y_) for t_ in ts])   # vazio à frente, piso atrás
            for run in np.split(np.arange(len(ts)), np.nonzero(np.diff(fr.astype(int)))[0] + 1):
                if fr[run[0]] and len(run) >= 2 and ts[run[-1]] > 0 and ts[run[0]] < gp_:
                    a_, b_ = A_ + v_ * (ts[run[0]] - 0.15), A_ + v_ * (ts[run[-1]] + 0.15)
                    c_.setdefault("bc", []).append([round(float(q), 2) for q in (a_[0], a_[1], b_[0], b_[1], y_, n_[0], n_[1])]); _nbc += 1
log("bicos de tabuleiro fechados com mureta (candidatos)", _nbc)

# lado sem guarda-corpo/muro, por ponto (bit 1 esquerda, 2 direita): borda dentro de outra pista na mesma cota
# (faixas lado a lado, ramos que se juntam, rua que chega na cabeceira) ou lado da pista gêmea (mureta central).
_dr = np.array([ri for ri in RG if fam(RG[ri][4]) == "drive"])
_dl = np.array([shapely.LineString(RG[ri][1]) for ri in _dr]); _dt = shapely.STRtree(_dl)
# travessia de pedestre no chão: na cota da pista que ela cruza (flutuava/afundava até 2 m, degrau no meio da via)
_nft = _nfp = _nfe = _nfc = 0
for ri in [r for r in RG if fam(RG[r][4]) == "foot"]:
    _p, _y, _b = RG[ri][1], RG[ri][2], RG[ri][3]; _dd = np.zeros(len(_y)); _ht = np.zeros(len(_y), bool)
    if any("is_tunnel" in f["values"] for f in rows[ri][3] or []):
        continue
    # passarela sobre a pista: ponte de verdade (acabava num bloco maciço no meio da rua); rampa/escada que o mapa põe dentro da rua: vai para a beira
    for k0, st in ((0, 1), (len(_y) - 1, -1)):                       # passarela que o mapa larga em cima da rua (sem continuação): a ponta recua até o canteiro
        if any(any(o_ != ri and o_ in RG and fam(RG[o_][4]) == "foot" for o_, _a in CONN.get(c_["connector_id"], [])) for c_ in rows[ri][8] or [] if (c_["at"] < 0.02 if k0 == 0 else c_["at"] > 0.98)):
            continue
        P_ = shapely.Point(_p[k0]); jj = [j for j in _dt.query(P_, predicate="dwithin", distance=9) if _dl[j].distance(P_) < WID[int(_dr[j])] / 2 + 0.5]
        for j in jj[:1]:
            rj = int(_dr[j]); hw_ = WID[rj] / 2 + 1.5
            if _y[k0] - float(np.interp(_dl[j].project(P_), SS[rj], RG[rj][2])) < 2:
                continue
            k = k0
            while 0 <= k < len(_y) and _dl[j].distance(shapely.Point(_p[k])) < hw_:
                k += st
            if not 0 <= k < len(_y) or abs(k - k0) < 1:
                continue
            c = _dl[j].interpolate(_dl[j].project(shapely.Point(_p[k]))); v_ = _p[k] - [c.x, c.y]; e_ = np.array([c.x, c.y]) + v_ / (np.hypot(*v_) or 1) * hw_
            for q in range(k0, k, st):
                _p[q] = _p[k] + (e_ - _p[k]) * abs(q - k) / abs(k0 - k)
            _nfc += 1
    _lo = []
    for k in range(len(_y)):
        P_ = shapely.Point(_p[k]); c_ = None
        for j in _dt.query(P_, predicate="dwithin", distance=9):
            rj = int(_dr[j]); _d = _dl[j].distance(P_) - WID[rj] / 2
            if _d < 0.8:
                _s = _dl[j].project(P_); e_ = _y[k] - float(np.interp(_s, SS[rj], RG[rj][2]))
                if e_ >= 3.5:
                    _b[max(k - 1, 0):k + 2] = True; _nfp += 1
                elif e_ > 0.6 and (c_ is None or _d < c_[0]):
                    c_ = (_d, j, _s)
        _lo.append(c_)
    k = 0
    while k < len(_lo):
        if _lo[k] is None:
            k += 1; continue
        e = k
        while e + 1 < len(_lo) and _lo[e + 1] is not None and _lo[e + 1][1] == _lo[k][1]:
            e += 1
        L_ = _dl[_lo[k][1]]; hw_ = WID[int(_dr[_lo[k][1]])] / 2 + 1.5; v_ = []
        for q in range(k, e + 1):
            c = L_.interpolate(_lo[q][2]); t1 = L_.interpolate(min(_lo[q][2] + 0.5, L_.length)); t0 = L_.interpolate(max(_lo[q][2] - 0.5, 0)); n_ = np.array([t1.y - t0.y, t0.x - t1.x]); n_ /= np.hypot(*n_) or 1
            v_.append((np.array([c.x, c.y]), n_, float(np.dot(_p[q] - [c.x, c.y], n_))))
        if (k == 0 or e == len(_lo) - 1 or v_[0][2] * v_[-1][2] > 0):   # atravessa de um lado ao outro: não mexe
            sg = 1 if sum(x[2] for x in v_) > 0 else -1
            for q, (c, n_, _l) in zip(range(k, e + 1), v_):
                _p[q] = c + n_ * sg * hw_; _nfe += 1
        k = e + 1
    SS[ri] = np.r_[0, np.cumsum(np.hypot(*np.diff(_p, axis=0).T))]
    for k in np.nonzero(~_b)[0]:
        P_ = shapely.Point(_p[k]); best = None
        for j in _dt.query(P_, predicate="dwithin", distance=9):
            rj = int(_dr[j]); _d = _dl[j].distance(P_) - WID[rj] / 2
            if _d > 0.3 or (best is not None and _d >= best[0]):
                continue
            _s = _dl[j].project(P_); _k = int(np.argmin(np.abs(SS[rj] - _s))); _e = float(np.interp(_s, SS[rj], RG[rj][2])) - _y[k]
            if not RG[rj][3][_k] and abs(_e) < 3:
                best = (_d, _e)
        if best is not None:
            _dd[k] = best[1] + 0.02; _ht[k] = True
    if _ht.any() and np.abs(_dd).max() > 0.1:
        _sf = np.r_[0, np.cumsum(np.hypot(*np.diff(_p, axis=0).T))]; _hi = np.nonzero(_ht)[0]
        for k in np.nonzero(~_ht & ~_b)[0]:
            j = _hi[np.argmin(np.abs(_sf[_hi] - _sf[k]))]; _dd[k] = _dd[j] * max(0.0, 1 - abs(_sf[j] - _sf[k]) / 8)
        _y += _dd; _nft += 1
log("travessias de pedestre na cota da pista", _nft, "passarela sobre pista (pontos)", _nfp, "rampas levadas à beira (pontos)", _nfe, "pontas recuadas", _nfc)
# ponta de ponte em cima de pista mais baixa (trecho is_bridge curto no Overture: o encontro descia na pista de baixo,
# ex. viaduto José Paula sobre a Florestan): a ponte continua pela própria via até 2,5 m além da borda da pista de baixo
def _over_low(ri, k):
    P_ = shapely.Point(RG[ri][1][k]); yk = RG[ri][2][k]
    for j in _dt.query(P_, predicate="dwithin", distance=16):
        rj = int(_dr[j])
        if rj == ri or _dl[j].distance(P_) > WID[rj] / 2 + 2.5:
            continue
        if np.interp(_dl[j].project(P_), SS[rj], RG[rj][2]) < yk - 3:
            return True
    return False
_nbx = 0
for ri in [r for r in RG if RG[r][3].any() and fam(RG[r][4]) == "drive"]:
    br_ = RG[ri][3]; idx = np.nonzero(br_)[0]
    for run in np.split(idx, np.nonzero(np.diff(idx) > 1)[0] + 1):
        for k0, st in ((int(run[0]), -1), (int(run[-1]), 1)):
            k = k0
            while _over_low(ri, k) and 0 <= k + st < len(br_) and abs(SS[ri][k + st] - SS[ri][k0]) < 40:
                k += st; br_[k] = True; _nbx += 1
log("pontes estendidas além da pista de baixo (pontos)", _nbx)
# aterro/muro cuja seção (largura inteira) cai sobre pista bem mais baixa: ali é vão, não bloco maciço dentro da faixa
_nby = 0
for ri in [r for r in RG if fam(RG[r][4]) == "drive" and (r in LIFT or RG[r][3].any())]:
    _p, _y, _b = RG[ri][1], RG[ri][2], RG[ri][3]
    _d = np.gradient(_p, axis=0); _d /= np.maximum(np.hypot(_d[:, 0], _d[:, 1]), 1e-6)[:, None]; _h = WID[ri] / 2
    _sec = shapely.linestrings(np.stack([_p + np.c_[_d[:, 1], -_d[:, 0]] * _h, _p - np.c_[_d[:, 1], -_d[:, 0]] * _h], axis=1))
    for k, j in zip(*_dt.query(_sec, predicate="dwithin", distance=8)):
        rj = int(_dr[j])
        if _b[k] or rj == ri or shapely.distance(_sec[k], _dl[j]) > WID[rj] / 2 - 0.2:
            continue
        s_ = _dl[j].project(shapely.ops.nearest_points(_sec[k], _dl[j])[1])
        if _y[k] - float(np.interp(s_, SS[rj], RG[rj][2])) > 3.5:
            _b[k] = True; _nby += 1
log("aterro sobre pista mais baixa virou vão (pontos)", _nby)
# linhas avulsas (chunk "ln"): [tipo, altura, x, y, z, ...]; tipo 0 defensa, 1 muro baixo de blocos
def _ln(tipo, alt, pts_):
    run = []; k0 = None
    for q_ in list(pts_) + [None]:
        k_ = q_ and f"{int((q_[0] - GX0) // CH)}_{int((q_[2] - GZ0) // CH)}"
        if run and k_ != k0:
            if q_ and shapely.contains_xy(AREA_BUF, q_[0], q_[2]): run.append(q_)
            if len(run) > 1: chunks.setdefault(k0, {"b": [], "r": []}).setdefault("ln", []).append([tipo, alt] + [round(float(v_), 2) for w_ in run for v_ in w_])
            run = []
        if q_ and shapely.contains_xy(AREA_BUF, q_[0], q_[2]): run.append(q_); k0 = k_
_sm3 = [((f[k] + f[k + 3]) / 2, (f[k + 1] + f[k + 4]) / 2, (f[k + 2] + f[k + 5]) / 2) for f in _slb for k in range(0, len(f) // 6 * 6, 6)]
_smid = shapely.STRtree([shapely.Point(q_[0], q_[2]) for q_ in _sm3])
def _emenda(out):                                                    # a defensa encosta na do canteiro vizinho (laje): sem falha na emenda
    for e_, at_ in ((out[0], 0), (out[-1], len(out) + 1)):
        P_ = shapely.Point(e_[0], e_[2]); c_ = [(math.hypot(_sm3[i][0] - e_[0], _sm3[i][2] - e_[2]), i) for i in _smid.query(P_, predicate="dwithin", distance=9)]
        if c_ and abs(_sm3[min(c_)[1]][1] - e_[1]) < 1: out.insert(at_, _sm3[min(c_)[1]])
    return out
# via expressa de mãos separadas por canteiro de 1 a 12 m: uma defensa contínua no meio (Street View do Anel Viário);
# vias.json {"nome", "sem_defensa": [lat0, lat1]} nos trechos em que só há grama
_SD = [(v_["nome"], sorted(v_["sem_defensa"])) for v_ in VIAS if "sem_defensa" in v_]; _SC = [(v_["nome"], sorted(v_["sem_canteiro"])) for v_ in VIAS if "sem_canteiro" in v_]; _nln = 0; _DC = {v_["nome"] for v_ in VIAS if v_.get("defensa_central")}; _exp = lambda r: RG[r][4] in ("motorway", "trunk") or rows[r][5] in _DC
for ri in [r for r in RG if _exp(r) and r not in ISLNK and _oneway(r) and len(RG[r][1]) > 2]:
    _p, _y = RG[ri][1], RG[ri][2]; _d = np.gradient(_p, axis=0); _d /= np.maximum(np.hypot(_d[:, 0], _d[:, 1]), 1e-6)[:, None]; out = []
    _la = to_lonlat(_p[:, 0], _p[:, 1])[1]; sd_ = [f_ for n_, f_ in _SD if n_ == rows[ri][5]]; ap_ = sg_ = False
    sc_ = [f_ for n_, f_ in _SC if n_ == rows[ri][5]]                # mãos coladas, só dupla amarela no meio
    for k in range(len(_p)):
        e_ = None
        if not any(a_ <= _la[k] <= c_ for a_, c_ in sc_) and (_d[k, 1] < -0.02 * abs(_d[k, 0]) or (abs(_d[k, 1]) <= 0.02 and _d[k, 0] > 0)):    # só uma das mãos gera a linha
            ray = shapely.LineString([_p[k], _p[k] + np.array([_d[k, 1], -_d[k, 0]]) * (WID[ri] / 2 + 24)]); P_ = shapely.Point(_p[k]); b_ = None   # mão direita: a outra mão fica à esquerda
            for j in _dt.query(ray, predicate="intersects"):
                rj = int(_dr[j])
                dd_ = P_.distance(ray.intersection(_dl[j]))
                if rj != ri and dd_ > WID[ri] / 2 and abs(float(np.interp(_dl[j].project(P_), SS[rj], RG[rj][2])) - _y[k]) < 2.5:                              # a continuação da própria via toca o ponto: não é a outra mão
                    b_ = (dd_, j, rj) if b_ is None or dd_ < b_[0] else b_
            if b_:
                dd_, j, rj = b_; s_ = _dl[j].project(shapely.Point(_p[k] + np.array([_d[k, 1], -_d[k, 0]]) * dd_)); q_ = int(np.clip(np.searchsorted(SS[rj], s_), 1, len(SS[rj]) - 1))
                t_ = RG[rj][1][q_] - RG[rj][1][q_ - 1]; t_ = t_ / (np.hypot(*t_) or 1); g_ = dd_ - WID[ri] / 2 - WID[rj] / 2; yj = float(np.interp(s_, SS[rj], RG[rj][2]))
                if _exp(rj) and rj not in ISLNK and float(np.dot(t_, _d[k])) < -0.9 and -2 < g_ < (16 if out else 12) and abs(yj - _y[k]) < 2 and (g_ < 1.5 or not any(a_ <= _la[k] <= c_ for a_, c_ in sd_)):
                    c_ = _p[k] + np.array([_d[k, 1], -_d[k, 0]]) * (WID[ri] / 2 + g_ / 2)
                    if not len(_smid.query(shapely.Point(c_), predicate="dwithin", distance=3.0)):
                        e_ = (c_[0], (_y[k] + yj) / 2, c_[1]); so_ = any(a_ <= _la[k] <= h_ for a_, h_ in sd_)
                        if out and so_ != sg_: out.append(e_); _ln(3 if sg_ else 2 if ap_ else 0, 0, out if sg_ else _emenda(out)); _nln += 1; out = []; ap_ = False     # tipo 3: só a faixa de grama
                        sg_ = so_; ap_ = ap_ or g_ < 1     # mãos quase coladas no mapa: canteiro estreito desenhado sob a defensa (tipo 2)
        if e_ is None:
            if len(out) > 2: _ln(3 if sg_ else 2 if ap_ else 0, 0, out if sg_ else _emenda(out)); _nln += 1
            out = []; ap_ = False
        else: out.append(e_)
    if len(out) > 2: _ln(3 if sg_ else 2 if ap_ else 0, 0, out if sg_ else _emenda(out)); _nln += 1
_MUR = []
for v_ in VIAS:                                                     # muro baixo na borda de uma via, do ponto "pt" ao "ate" (Street View)
    if "mureta" not in v_: continue
    A_ = to_xz(np.array([v_["pt"][1], v_["ate"][1]]), np.array([v_["pt"][0], v_["ate"][0]])); S_ = shapely.LineString(np.column_stack(A_)); out = []
    for t_ in np.arange(0, S_.length + 1, 4.0):
        P_ = S_.interpolate(t_); c_ = [j for j in _dt.query(P_, predicate="dwithin", distance=14) if rows[int(_dr[j])][5] == v_["nome"]]
        if not c_: continue
        L_v, M_v = ({"N": (0, -1), "S": (0, 1), "W": (-1, 0), "E": (1, 0)}[v_[k_]] for k_ in ("lado_da_via", "mureta"))
        c_ = max(c_, key=lambda j: np.dot(L_v, _dl[j].interpolate(_dl[j].project(P_)).coords[0])); rj = int(_dr[c_]); s_ = _dl[c_].project(P_)
        q_ = _dl[c_].interpolate(s_); r_ = _dl[c_].interpolate(min(s_ + 1, _dl[c_].length)); l_ = _dl[c_].interpolate(max(s_ - 1, 0)); n_ = np.array([r_.y - l_.y, l_.x - r_.x]); n_ /= np.hypot(*n_) or 1
        n_ = n_ if n_ @ M_v > 0 else -n_
        out.append((q_.x + n_[0] * (WID[rj] / 2 + 0.35), float(np.interp(s_, SS[rj], RG[rj][2])), q_.y + n_[1] * (WID[rj] / 2 + 0.35)))
    _ln(v_.get("tipo", 1), v_["altura"], out)
    if v_.get("tipo", 1) == 1 and len(out) > 1: _MUR.append(shapely.LineString([(q_[0], q_[2]) for q_ in out]))
_MUR = shapely.union_all(_MUR)
log("defensa no canteiro central de via expressa: linhas", _nln)
SIDE, RECRI = {}, {}                    # RECRI: id do registro do chunk -> (rua, pontos), p/ o muro de arrimo tardio
def _side(ri):
    pts, y = RG[ri][1], RG[ri][2]
    if len(pts) < 2:
        return None
    d_ = np.gradient(pts, axis=0); d_ /= np.maximum(np.hypot(d_[:, 0], d_[:, 1]), 1e-6)[:, None]
    m_ = np.zeros(len(pts), int)
    if ri in TWIN:
        m_ |= np.where(TWIN[ri] > 0, 1, 0) | np.where(TWIN[ri] < 0, 2, 0)
    for bit, sd in ((1, 1), (2, -1)):
        hw_ = WID[ri] / 2 + 0.25
        P = shapely.points(pts[:, 0] + d_[:, 1] * sd * hw_, pts[:, 1] - d_[:, 0] * sd * hw_)
        a_, b_ = _dt.query(P, predicate="dwithin", distance=0.0 + 1e-6 + 11)
        k_ = _dr[b_] != ri; a_, b_ = a_[k_], b_[k_]
        if not len(a_):
            continue
        L_ = _dl[b_]; dd = shapely.distance(P[a_], L_); sp = shapely.line_locate_point(L_, P[a_])
        rj_ = _dr[b_]
        hwb = np.array([WID[int(r)] / 2 for r in rj_])
        yb = np.array([np.interp(q, SS[int(r)], RG[int(r)][2]) for q, r in zip(sp, rj_)])
        ok = (dd < hwb - 0.1) & (np.abs(yb - y[a_]) < 1.5)
        m_[a_[ok]] |= bit
    return m_
for ri in set(LIFT) | {ri for ri in RG if RG[ri][3].any()}:
    m_ = _side(ri)
    if m_ is not None and m_.any():
        SIDE[ri] = m_
log("bordas sem guarda-corpo (dentro de outra pista ou pista gêmea): ruas", len(SIDE))

# leito de TODAS as vias (pontes inclusive, largura cheia + folga) para os pilares não caírem sobre a pista de baixo
_PK = [ri for ri in RG if RG[ri][4] in RW and RG[ri][4] not in FOOT and not any("is_tunnel" in f["values"] for f in rows[ri][3] or [])]
_PS = [shapely.LineString(RG[ri][1]).buffer((rows[ri][4][0]["value"] if rows[ri][4] and rows[ri][4][0]["value"] else RW[RG[ri][4]]) / 2 + 1.0, cap_style="flat") for ri in _PK]
_PT = shapely.STRtree(_PS)
def _sob(ri, poly, top):
    """há outra via passando por baixo deste pilar (mais de 2 m abaixo do tabuleiro)?"""
    for j in _PT.query(poly, predicate="intersects"):
        rj = _PK[j]
        if rj == ri:
            continue
        L_ = shapely.LineString(RG[rj][1]); c_ = poly.centroid
        if np.interp(L_.project(c_), SS[rj], RG[rj][2]) < top - 2.0:
            return True
    return False
# calçada por ponto e lado: alça nunca tem; em avenida de pista única (mãos separadas) só onde há frente de lote a até 30 m
# sem outra pista no meio (canteiro central e beira de via expressa são grama). vias.json manda quando há conferência.
SWP = {}; SWW0 = ("motorway", "trunk", "primary", "secondary", "tertiary", "residential", "unclassified", "living_street")
_bt = shapely.STRtree([b_[0] for b_ in BLD]); _nsw = 0
def _corre(v, s_, val, m):                                          # inverte trechos internos de valor val mais curtos que m metros
    for run in np.split(np.arange(len(v)), np.nonzero(np.diff(v.astype(int)))[0] + 1):
        if v[run[0]] == val and s_[run[-1]] - s_[run[0]] < m and (run[0] > 0 or run[-1] < len(v) - 1):
            v[run] = not val
def _mao(ri):
    return any(a["access_type"] == "denied" and a["when"] and a["when"]["heading"] == "backward" and not a["when"]["mode"] for a in rows[ri][6] or [])
for ri in RG:
    if fam(RG[ri][4]) != "drive" or ri in VSW:
        continue
    if ri in ISLNK:
        SWP[ri] = np.zeros((len(RG[ri][1]), 2), bool); continue
    if len(RG[ri][1]) < 2 or RG[ri][4] not in SWW0:
        continue
    mu_ = RG[ri][4] in ("motorway", "trunk", "primary", "secondary", "tertiary") and _mao(ri)
    _p = RG[ri][1]; _d = np.gradient(_p, axis=0); _d /= np.maximum(np.hypot(_d[:, 0], _d[:, 1]), 1e-6)[:, None]; m_ = np.zeros((len(_p), 2), bool)
    for k, sd in ((0, 1), (1, -1)):
        _n = np.c_[_d[:, 1], -_d[:, 0]] * sd; e_ = _p + _n * (WID[ri] / 2 + 0.5); f_ = _p + _n * (WID[ri] / 2 + 30)
        ray = shapely.linestrings(np.stack([e_, f_], 1)); P_ = shapely.points(e_)
        db = np.full(len(_p), np.inf); dr_ = np.full(len(_p), np.inf)
        a_, b_ = _bt.query(ray, predicate="dwithin", distance=5.0); np.minimum.at(db, a_, shapely.distance(P_[a_], _bt.geometries[b_]))
        a_, b_ = _dt.query(ray, predicate="intersects"); o_ = _dr[b_] != ri; a_, b_ = a_[o_], b_[o_]
        if not mu_:                                                  # rua comum: só perde a calçada do lado de avenida paralela colada (até 25 m)
            pr_ = np.array([RG[int(r)][4] in ("motorway", "trunk", "primary", "secondary") and int(r) not in ISLNK and _mao(int(r)) for r in _dr[b_]], bool); a_, b_ = a_[pr_], b_[pr_]
            if len(a_):
                q_ = shapely.line_locate_point(_dl[b_], P_[a_]); t0 = shapely.get_coordinates(shapely.line_interpolate_point(_dl[b_], np.maximum(q_ - 1, 0))); t1 = shapely.get_coordinates(shapely.line_interpolate_point(_dl[b_], q_ + 1))
                t_ = t1 - t0; t_ /= np.maximum(np.hypot(*t_.T), 1e-6)[:, None]; k_ = np.abs((t_ * _d[a_]).sum(1)) > 0.9; a_, b_ = a_[k_], b_[k_]
        np.minimum.at(dr_, a_, shapely.distance(P_[a_], shapely.intersection(ray[a_], _dl[b_])))
        v = (db < 34) & (db < dr_) if mu_ else ~((dr_ < 31) & (dr_ < db)); _corre(v, SS[ri], False, 60); _corre(v, SS[ri], True, 40); m_[:, k] = v
    SWP[ri] = m_; _nsw += 1
for nv_, (ri, e_) in _PAI.items():                                    # fatia de emenda: calçada igual à da via de onde saiu
    if ri in SWP: SWP[nv_] = np.repeat(np.asarray(SWP[ri])[[e_]], len(RG[nv_][1]), 0)
    else: SWP.pop(nv_, None)
log("calçada só com frente de lote: avenidas de mão única", _nsw, "alças sem calçada", sum(r in SWP for r in ISLNK))
BP = []                                       # pilares: [x, y base, z, altura, rumo, 0 viaduto/1 passarela, largura]
for ri, (g, sub, cls, flags, widths, name, acc, speeds, conns) in enumerate(rows):
    if ri not in RG:
        continue
    line, pts, y, bridge, cls, L, t = RG[ri]
    w = WID[ri]
    if not any("is_tunnel" in f["values"] for f in flags or []):
        nb = ~bridge & ~LIFT.get(ri, np.zeros(len(pts), bool))
        RSAMP.append(np.column_stack([pts[nb], y[nb] - (0.3 if cls in DRIVE else 0.35), np.full(nb.sum(), w / 2), np.full(nb.sum(), ri)]))
    # mão única: sentido contrário negado para todos os modos (não só pedestre)
    oneway = any(a["access_type"] == "denied" and a["when"] and a["when"]["heading"] == "backward" and not a["when"]["mode"]
                 for a in acc or [])
    if name and name not in name_ix:
        name_ix[name] = len(names); names.append(name)
    nid = name_ix.get(name, -1)
    if ri not in _PAI and (cls in DRIVE or cls == "pedestrian"):       # calçadão: letreiros voltados para ele
        vmax = next((v["max_speed"]["value"] for v in speeds or [] if v["max_speed"] and not v["when"]), None)
        RL.append((line, cls, w, name, oneway, vmax, conns or []))
    inside = shapely.contains_xy(AREA_BUF, pts[:, 0], pts[:, 1])
    ck = [f"{int((x - GX0) // CH)}_{int((z - GZ0) // CH)}" for x, z in pts]
    run = []
    lf0_ = LIFT.get(ri, np.zeros(len(pts), bool))
    for k in range(len(pts)):
        if inside[k]:
            run.append(k)
        # registro novo também onde começa/acaba a ponte ou o trecho erguido (sem tabuleiro/muro na pista comum)
        tr_ = k + 1 < len(pts) and (bridge[k] != bridge[k + 1] or lf0_[k] != lf0_[k + 1] or ri in SWP and (SWP[ri][k] != SWP[ri][k + 1]).any())   # e onde a calçada começa/acaba
        if run and (not inside[k] or k == len(pts) - 1 or ck[k + 1] != ck[k] or tr_):
            core_ = list(run)                   # pontos que definem a flag (sem o de costura)
            if k + 1 < len(pts) and inside[k] and inside[k + 1]:
                run.append(k + 1)               # costura com o chunk vizinho / trecho seguinte
            if len(run) >= 2:
                xyz = []
                for q in run:
                    xyz += [r1(pts[q, 0]), round(float(y[q]), 2), r1(pts[q, 1])]
                lf_ = LIFT.get(ri, None)
                fl_ = int(bridge[core_].any()) | (2 if oneway else 0) | (4 if lf_ is not None and lf_[core_].any() else 0)
                ct_ = CUT.get(ri, (False, False)); fl_ |= (8 if run[0] == 0 and not ct_[0] else 0) | (16 if run[-1] == len(pts) - 1 and not ct_[1] else 0)   # ponta real (não costura)
                if ri in VSW:                                          # sem calçada (Street View): 32 esquerda, 64 direita
                    fl_ |= (0 if VSW[ri][0] else 32) | (0 if VSW[ri][1] else 64)
                elif ri in SWP:
                    v_ = SWP[ri][core_[len(core_) // 2]]; fl_ |= (0 if v_[0] else 32) | (0 if v_[1] else 64)
                fl_ |= VFL.get(ri, 0)                                  # 128 sem alambrado, 256/512 defensa esq./dir.
                if ri in VAT and fl_ & 1:                              # 2048: ponte com cabeceira em aterro (talude sob o tabuleiro)
                    fl_ |= 2048
                rec_ = [RCLS.index(cls), w, fl_, nid, xyz]
                if fl_ & 5 and ri in SIDE and SIDE[ri][run].any():
                    rec_.append(SIDE[ri][run].tolist())                 # lados sem guarda-corpo, por ponto
                chunks.setdefault(ck[run[0]], {"b": [], "r": []})["r"].append(rec_); RECRI[id(rec_)] = (ri, list(run))
            run = []
    if bridge.any() and cls in RW:
        idx = np.nonzero(bridge)[0]; s_ = SS[ri]; foot = cls in FOOT
        for run in np.split(idx, np.nonzero(np.diff(idx) > 1)[0] + 1):
            Lr = s_[run[-1]] - s_[run[0]]; sp = 16 if foot else 24
            for kq in range(1, int(Lr // sp) + 1):
                for sh in (0, 4, -4, 8, -8, 12, -12):
                    sp_ = s_[run[0]] + Lr * kq / (int(Lr // sp) + 1) + sh
                    if not s_[run[0]] + 2 < sp_ < s_[run[-1]] - 2:
                        continue
                    px_, pz_ = np.interp(sp_, s_, pts[:, 0]), np.interp(sp_, s_, pts[:, 1])
                    tx_, tz_ = np.interp(sp_ + 1, s_, pts[:, 0]) - np.interp(sp_ - 1, s_, pts[:, 0]), np.interp(sp_ + 1, s_, pts[:, 1]) - np.interp(sp_ - 1, s_, pts[:, 1])
                    tl_ = math.hypot(tx_, tz_) or 1; tx_, tz_ = tx_ / tl_, tz_ / tl_
                    hw_ = (w / 2 + 0.3) if foot else max(w / 2 - 1.5, 0.8)
                    cols_ = [0.0] if foot or w < 9 else [-(w / 2 - 2.2), w / 2 - 2.2]     # só as colunas tocam o chão (travessa fica no alto)
                    foot_pr = shapely.MultiPoint([(px_ + tz_ * o_, pz_ - tx_ * o_) for o_ in cols_]).buffer(1.0 if foot or w >= 9 else 1.6)
                    gy_ = float(ground(px_, pz_)); top_ = float(np.interp(sp_, s_, y)) - (0.6 if foot else 1.4)
                    if len(RSTREE.query(foot_pr, predicate="intersects")) or _sob(ri, foot_pr, top_):   # não plantar pilar na pista de baixo
                        continue
                    if top_ - gy_ > 1.2 and AREA_BUF.contains(shapely.Point(px_, pz_)):
                        chunks.setdefault(f"{int((px_ - GX0) // CH)}_{int((pz_ - GZ0) // CH)}", {"b": [], "r": []}).setdefault("bp", []).append(
                            [r1(px_), r1(gy_ - 0.5), r1(pz_), r1(top_ - gy_ + 0.5), round(math.atan2(tx_, tz_), 3), int(foot), w])
                        BP.append(1)
                    break
    if cls in DRIVE and cls != "service":
        cut = line.intersection(AREA.exterior)
        for p in getattr(cut, "geoms", [cut]):
            if p.geom_type != "Point":
                continue
            s = line.project(p)
            a, b = line.interpolate(max(s - 5, 0)), line.interpolate(min(s + 5, L))
            barriers.append([r1(p.x), r1(float(ground(p.x, p.y))), r1(p.y),
                             round(math.atan2(b.x - a.x, b.y - a.y), 3), w, RCLS.index(cls)])
log("pilares de ponte", len(BP))
log("ruas ok; barreiras", len(barriers))
# ---------------------------------------------------------------- terreno nunca cobre a pista
# cada nó fica com a rua mais próxima (distância à borda): dentro do leito o terreno encosta na pista,
# até 8 m da borda ele não passa da pista (corte de talude) -> rua não some e a colisão (pista) bate com o que se vê
RS = np.concatenate(RSAMP)
ND = np.full(H.shape, np.inf, np.float32); NY = np.zeros(H.shape, np.float32)
NSL = np.full(H.shape, 0.45, np.float32); ND2 = np.full(H.shape, np.inf, np.float32); NY2 = np.zeros(H.shape, np.float32)   # *2: só vias fora de trincheira                          # inclinação do talude da rua mais próxima (trincheira 1:1)
_TSL = np.full(max(RG) + 1, 0.45, np.float32); _TPL = np.full(max(RG) + 1, 8.0, np.float32)
for _r, (_a, _b) in TRINCH.items():
    _TSL[_r], _TPL[_r] = _a, _b
CAPM = np.full(H.shape, np.inf, np.float32)                       # teto pelo MENOR entre as ruas vizinhas (pistas em níveis diferentes)
for b in range(0, len(RS), 200_000):
    sb = RS[b:b + 200_000]
    ci = np.rint((sb[:, 0] - GX0) / CELL).astype(int)[:, None] + oi
    cj = np.rint((sb[:, 1] - GZ0) / CELL).astype(int)[:, None] + oj
    ok = (ci >= 0) & (ci < NX) & (cj >= 0) & (cj < NZ)
    d = np.hypot(GX0 + ci * CELL - sb[:, 0:1], GZ0 + cj * CELL - sb[:, 1:2]) - sb[:, 3:4]
    ok &= d < 15                                             # 15 m > diagonal da célula: nenhum canto alto na célula da borda
    ci, cj, d = ci[ok], cj[ok], d[ok]
    yy = np.broadcast_to(sb[:, 2:3], ok.shape)[ok]
    rr = np.broadcast_to(sb[:, 4:5], ok.shape)[ok].astype(np.int64)
    o = np.argsort(-d)
    ci, cj, d, yy, rr = ci[o], cj[o], d[o], yy[o], rr[o]
    # teto: de cada rua, só o ponto mais próximo do nó (a própria ladeira não rebaixa o nó); entre ruas, o menor
    _k = (cj.astype(np.int64) * NX + ci) * 1_000_000 + rr
    _, _u = np.unique(_k[::-1], return_index=True); _u = len(_k) - 1 - _u
    _tk = rr[_u]                                                  # trincheira: talude íngreme logo após a borda
    np.minimum.at(CAPM, (cj[_u], ci[_u]), yy[_u] - 0.1 + _TSL[_tk] * np.maximum(d[_u] - _TPL[_tk], 0))
    better = d < ND[cj, ci]
    ND[cj[better], ci[better]] = d[better]; NY[cj[better], ci[better]] = yy[better]; NSL[cj[better], ci[better]] = _TSL[rr[better]]
    b2_ = (d < ND2[cj, ci]) & (_TSL[rr] < 0.9)
    ND2[cj[b2_], ci[b2_]] = d[b2_]; NY2[cj[b2_], ci[b2_]] = yy[b2_]
near = np.isfinite(ND)
before = H.copy()
_CAP = CAPM                                                        # plano até 8 m da borda, depois rampa 1:2,2 (trincheira: 3 m e 1:1)
H = np.where(near, np.minimum(H, _CAP), H)                          # não cobre a pista
H = np.where(near & (ND <= 4), np.maximum(H, np.minimum(NY - 0.6, _CAP)), H)           # nem deixa a pista flutuando
_C = np.where(near, _CAP, np.inf).astype(np.float32)
_F = np.where(near & (ND <= 4), np.minimum(NY - 0.6, _CAP), -np.inf).astype(np.float32)
_P = np.where(pad, H, -np.inf).astype(np.float32)          # platô de prédio também puxa o vizinho (sem barranco até o lote)
for _ in range(10):                                                  # propaga ~70 m: teto do terreno sobe 0,65 m por metro
    for di_, dj_ in ((1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (1, -1), (-1, 1), (-1, -1)):
        st_ = CELL * math.hypot(di_, dj_) * 0.45
        for A_, fill_, op_ in ((_C, np.inf, np.minimum), (_F, -np.inf, np.maximum), (_P, -np.inf, np.maximum)):
            sh_ = np.full_like(A_, fill_)
            sh_[max(dj_, 0):A_.shape[0] + min(dj_, 0), max(di_, 0):A_.shape[1] + min(di_, 0)] = \
                A_[max(-dj_, 0):A_.shape[0] + min(-dj_, 0), max(-di_, 0):A_.shape[1] + min(-di_, 0)]
            if A_ is _C:                                             # teto sobe na inclinação da trincheira perto dela
                ns_ = np.full_like(NSL, 0.45)
                ns_[max(dj_, 0):NSL.shape[0] + min(dj_, 0), max(di_, 0):NSL.shape[1] + min(di_, 0)] = \
                    NSL[max(-dj_, 0):NSL.shape[0] + min(-dj_, 0), max(-di_, 0):NSL.shape[1] + min(-di_, 0)]
                A_[:] = op_(A_, sh_ + st_ / 0.45 * np.maximum(NSL, ns_))
                continue
            A_[:] = op_(A_, sh_ + (st_ if fill_ > 0 else -st_))
# rua (fora da trincheira) no alto do corte: o terreno junto dela fica na cota dela (muro de contenção), não cai com o talude
_C = np.maximum(_C, np.where(ND2 <= 4, NY2 - 0.6, -np.inf)).astype(np.float32)
_lo = np.maximum(np.where(~near & (MASK > 0), _F, -np.inf), _P)
_Hn = np.where(_lo <= _C, np.clip(H, _lo, _C), (_lo + _C) / 2)    # conflito rua x platô: meio-termo
_Hn = np.where(near, np.minimum(_Hn, _C), _Hn)                     # pista nunca coberta
_Hn = np.where(pad, H, _Hn)
# vão curto (até 25 m) entre duas pistas de cota parecida: o chão vai de uma à outra em rampa suave (canteiro/talude leve), sem vala
_gx = []
for ri in [r for r in RG if fam(RG[r][4]) == "drive" and r not in TRINCH and len(RG[r][1]) > 1]:
    _p, _y, _b = RG[ri][1], RG[ri][2], RG[ri][3]; _d = np.gradient(_p, axis=0); _d /= np.maximum(np.hypot(_d[:, 0], _d[:, 1]), 1e-6)[:, None]
    for sd in (1, -1):
        _n = np.c_[_d[:, 1], -_d[:, 0]] * sd; e_ = _p + _n * WID[ri] / 2; ray = shapely.linestrings(np.stack([e_, e_ + _n * 32], 1)); P_ = shapely.points(e_)
        a_, b_ = _dt.query(ray, predicate="intersects"); o_ = (_dr[b_] != ri) & ~_b[a_]; a_, b_ = a_[o_], b_[o_]
        best = {}
        for i_, j_, d_ in zip(a_, b_, shapely.distance(P_[a_], shapely.intersection(ray[a_], _dl[b_]))):
            if d_ < best.get(i_, (99,))[0]:
                best[i_] = (d_, j_)
        for i_, (d_, j_) in best.items():
            rj = int(_dr[j_]); g_ = d_ - WID[rj] / 2
            if not 1 < g_ < 25 or rj in TRINCH:
                continue
            s_ = _dl[j_].project(shapely.Point(e_[i_] + _n[i_] * d_)); q_ = int(np.argmin(np.abs(SS[rj] - s_))); yj = float(np.interp(s_, SS[rj], RG[rj][2]))
            if RG[rj][3][q_] or abs(yj - _y[i_]) > min(4.0, 0.5 * g_ + 0.5):
                continue
            if len(_WT.query(shapely.LineString([e_[i_], e_[i_] + _n[i_] * g_]), predicate="intersects")):   # córrego no meio: é vala mesmo
                continue
            for t_ in np.arange(0, g_ + 0.1, 2.5):
                c_ = e_[i_] + _n[i_] * t_; _gx.append((c_[0], c_[1], _y[i_] + (yj - _y[i_]) * t_ / g_ - 0.45))
_gx = np.array(_gx); _G = np.full(H.shape, np.inf); _Gd = np.full(H.shape, np.inf)
for dj_ in (-1, 0, 1, 2):
    for di_ in (-1, 0, 1, 2):
        ci = np.floor((_gx[:, 0] - GX0) / CELL).astype(int) + di_; cj = np.floor((_gx[:, 1] - GZ0) / CELL).astype(int) + dj_
        ok = (ci >= 0) & (ci < NX) & (cj >= 0) & (cj < NZ); ci, cj, v_ = ci[ok], cj[ok], _gx[ok]
        d_ = np.hypot(GX0 + ci * CELL - v_[:, 0], GZ0 + cj * CELL - v_[:, 1]); o_ = np.argsort(-d_); ci, cj, d_, v_ = ci[o_], cj[o_], d_[o_], v_[o_]
        m_ = (d_ < 14.2) & (d_ < _Gd[cj, ci]); _Gd[cj[m_], ci[m_]] = d_[m_]; _G[cj[m_], ci[m_]] = v_[m_, 2]
_CL = np.full(H.shape, np.inf)                                     # nem cobre pista mais baixa que passa ali (inclusive as erguidas, que não entram no teto _C)
_lp = np.concatenate([np.c_[RG[r][1], RG[r][2], np.full(len(RG[r][2]), WID[r] / 2)][~RG[r][3]] for r in RG if fam(RG[r][4]) != "rail" and (~RG[r][3]).any()])
for dj_ in range(-2, 4):
    for di_ in range(-2, 4):
        ci = np.floor((_lp[:, 0] - GX0) / CELL).astype(int) + di_; cj = np.floor((_lp[:, 1] - GZ0) / CELL).astype(int) + dj_
        ok = (ci >= 0) & (ci < NX) & (cj >= 0) & (cj < NZ); ci, cj, v_ = ci[ok], cj[ok], _lp[ok]
        d_ = np.hypot(GX0 + ci * CELL - v_[:, 0], GZ0 + cj * CELL - v_[:, 1]) - v_[:, 3]
        np.minimum.at(_CL, (cj, ci), v_[:, 2] - 0.4 + 0.5 * np.maximum(d_ - 10, 0))
_G = np.where(np.isfinite(_G), np.minimum(_G, _CL), np.inf)
_m = np.isfinite(_G) & ~pad; _VAOP = _m & (_Gd < 11)               # a escavação dos córregos não reabre a vala
_ng = int((_m & (np.minimum(_G, _C) > _Hn + 0.3)).sum())
_Hn = np.where(_m, np.maximum(_Hn, np.minimum(_G, _C)), _Hn)
log("vão entre pistas aterrado em rampa suave (nós)", _ng)
_tal = _Hn < H - 0.05; _ate = _Hn > H + 0.05
H = _Hn
log("talude 1:2,2 junto às ruas: nós cortados", int(_tal.sum()), "aterrados", int(_ate.sum()))
exec(open(ROOT / "tools/agua.py", encoding="utf-8").read())   # leitos de rios, córregos e lagos + superfície da água
H = H.astype(np.float32)
import lotes; log("lotes comerciais no nível da via", lotes.nivela(H, X, Z, ground, RS, chunks, BLD, PADS))
# último passo: a malha desenhada (2 triângulos por célula) não passa do asfalto em ponto nenhum da largura da pista
import terra
_m = dict(gx0=GX0, gz0=GZ0, cell=CELL, nx=NX, nz=NZ)
_tp_ = np.concatenate([terra.amostra(np.c_[RG[r][1][:, 0], RG[r][2], RG[r][1][:, 1]], WID[r]) for r in RG if fam(RG[r][4]) == "drive" and len(RG[r][1]) > 1])
_hc = H.ravel().copy(); _nd = terra.baixa(_hc, _m, _tp_); H = _hc.reshape(H.shape)
log("terreno baixado sob o asfalto (nós)", _nd)
log("terreno sob ruas: nós rebaixados", int((H < before - 0.05).sum()), "erguidos", int((H > before + 0.05).sum()))
import pickle; CACHE.write_bytes(pickle.dumps((BLD, RL)))      # para o modo rápido
exec(open(ROOT / "tools/signs.py", encoding="utf-8").read())   # placas de trânsito e letreiros

# ---------------------------------------------------------------- árvores
# Copa real (mapa de copa 1 m), longe de prédios e ruas.
MS = 5
mw, mh = (GX1 - GX0) // MS, (GZ1 - GZ0) // MS
occ = Image.new("L", (mw, mh), 0)
od = ImageDraw.Draw(occ)
mp = lambda x, z: list(zip(((np.asarray(x) - GX0) / MS).tolist(), ((np.asarray(z) - GZ0) / MS).tolist()))
for ck in chunks.values():
    for b in ck["b"]:
        r = np.array(b[5]).reshape(-1, 2)
        od.polygon(mp(r[:, 0], r[:, 1]), fill=255)
occ = np.array(occ, np.float32) / 255
# árvore por árvore: picos locais do mapa de copa 1 m (Meta/WRI, CC BY 4.0; tools/fetch_chm.py), em grade de ~2,4 m
CH_ = np.load(RAW / "chm_sjc.npz")
TX, TZ, TH, TR = [], [], [], []
CHMS = []
for k in range(int(CH_["n"])):
    # desempate: alturas em metros inteiros fariam platôs com vários picos
    C = CH_[f"chm{k}"].astype(np.float32) + np.random.default_rng(k).random(CH_[f"chm{k}"].shape, np.float32) * 0.01; x0m, y0m, res = float(CH_[f"x0{k}"]), float(CH_[f"y0{k}"]), float(CH_[f"res{k}"])
    mx = win(C, 5).max(axis=(2, 3))                       # pico em ~12 m: uma árvore por copa
    pk = (C >= 2) & (C >= mx)                             # mapa subestima árvores de rua: aceita 2 m
    jj, ii = np.nonzero(pk)
    # raio da copa: área em volta (±12 m) que fica acima de metade da altura do pico
    pad5 = np.pad(C, 5)
    cnt = np.zeros(len(jj), np.float32)
    for dj in range(-5, 6):
        for di in range(-5, 6):
            if dj * dj + di * di <= 25:
                cnt += pad5[jj + 5 + dj, ii + 5 + di] > 0.5 * C[jj, ii]
    rm = res * math.cos(math.radians(23.2))                  # metro de Mercator -> metro real
    r = np.clip(np.sqrt(cnt * rm * rm / np.pi), 1.2, 9.0)
    X = x0m + (ii + 0.5) * res; Y = y0m - (jj + 0.5) * res
    lon = X / 20037508.342789244 * 180; lat = np.degrees(2 * np.arctan(np.exp(Y / 6378137)) - np.pi / 2)
    x, z = to_xz(lon, lat)
    TX.append(x); TZ.append(z); TH.append(C[jj, ii]); TR.append(r)
    CHMS.append((CH_[f"chm{k}"], x0m, y0m, res))
gx, gz, nd, tr_ = [np.concatenate(v) for v in (TX, TZ, TH, TR)]
oi, oj = np.clip(((gx - GX0) / MS).astype(int), 0, mw - 1), np.clip(((gz - GZ0) / MS).astype(int), 0, mh - 1)
keep = (occ[oj, oi] == 0) & shapely.contains_xy(AREA, gx, gz)            # tronco fora de prédio
keep[RSTREE.query(shapely.points(gx, gz), predicate="within")[0]] = False    # e fora do leito da pista (copa pode cobrir a rua)
gx, gz, nd, tr_ = gx[keep], gz[keep], nd[keep], tr_[keep]
# copa não invade a vizinha: raio <= metade da distância ao pico mais próximo
_pts = shapely.points(gx, gz); _i, _d = shapely.STRtree(_pts).query_nearest(_pts, exclusive=True, return_distance=True, all_matches=False)
_nn = np.full(len(gx), 99.0); np.minimum.at(_nn, _i[0], _d)
tr_ = np.clip(np.minimum(tr_, _nn * 0.55), 1.2, 9.0)
# árvores de rua: o mapa subestima copas baixas e estreitas sobre a calçada. Onde a calçada tem sinal de copa
# (>= 1 m no mapa) e não há árvore a menos de 6 m, planta uma árvore de rua a ~1 m do meio-fio, a cada ~7 m.
def chm_at(x, z):
    lon, lat = x / 102352 - 45.88, -z / 110574 - 23.20
    X = lon * 20037508.342789244 / 180; Y = np.log(np.tan((90 + lat) * np.pi / 360)) * 6378137
    v = np.zeros(len(x), np.float32)
    for C, x0m, y0m, res in CHMS:
        i = ((X - x0m) / res).astype(int); j = ((y0m - Y) / res).astype(int)
        for dj in (-1, 0, 1):
            for di in (-1, 0, 1):
                ok = (j + dj >= 0) & (j + dj < C.shape[0]) & (i + di >= 0) & (i + di < C.shape[1])
                v[ok] = np.maximum(v[ok], C[j[ok] + dj, i[ok] + di])
    return v
SX, SZ = [], []
for line, hb, cls in RLINE:
    if cls in ("motorway", "pedestrian") or line.length < 10:
        continue
    for side in (1, -1):
        oc = line.offset_curve(side * (hb + 0.8))
        if oc.is_empty or oc.length < 7:
            continue
        p = shapely.line_interpolate_point(oc, np.arange(3.5, oc.length, 7.0))
        SX.append(shapely.get_x(p)); SZ.append(shapely.get_y(p))
sx_, sz_ = np.concatenate(SX), np.concatenate(SZ)
sig = chm_at(sx_, sz_)
oi, oj = np.clip(((sx_ - GX0) / MS).astype(int), 0, mw - 1), np.clip(((sz_ - GZ0) / MS).astype(int), 0, mh - 1)
k2 = (sig >= 1) & (occ[oj, oi] == 0) & shapely.contains_xy(AREA, sx_, sz_)
sp = shapely.points(sx_, sz_)
k2[RSTREE.query(sp, predicate="within")[0]] = False
k2[np.unique(shapely.STRtree(shapely.points(gx, gz)).query(sp, predicate="dwithin", distance=6.0)[0])] = False
sx_, sz_, sig = sx_[k2], sz_[k2], sig[k2]
_, u = np.unique(np.column_stack([np.round(sx_ / 6), np.round(sz_ / 6)]), axis=0, return_index=True)   # calçadas dos dois lados de ruas vizinhas
sx_, sz_, sig = sx_[u], sz_[u], sig[u]
log("árvores de rua (calçada)", len(sx_))
gx, gz = np.concatenate([gx, sx_]), np.concatenate([gz, sz_])
nd = np.concatenate([nd, np.clip(sig + 4, 5, 10)])
tr_ = np.concatenate([tr_, np.clip(sig * 0.6 + 2, 2.5, 4.5)])
ty = ground(gx, gz)
th = np.clip(nd, 3, 35)
for x, y, z, h, rr in zip(gx, ty, gz, th, tr_):
    chunk(x, z).setdefault("t", []).extend([r1(x), r1(y), r1(z), r1(h), r1(rr)])
log("tipos de copa", {"pequena": int((tr_ < 2.5).sum()), "média": int(((tr_ >= 2.5) & (tr_ < 5)).sum()), "larga": int((tr_ >= 5).sum())})
log("árvores", len(gx))

if not RETOMA:                                # para --ruas: placas, muros e árvores reaproveitados (só a cota acompanha o terreno)
    import pickle
    _ex = {k: (v.get("sg"), v.get("t"), [b for b in v["b"] if b[0] >= 8]) for k, v in chunks.items()}
    (RAW / "cache_extras.pkl").write_bytes(pickle.dumps((H, _ex, STY), protocol=5)); del _ex
# ---------------------------------------------------------------- calçadas contínuas
# área de calçada = união das faixas (pista + calçada) menos as pistas: esquinas fechadas e arredondadas,
# sem sobreposição nos cruzamentos. Cota = pista mais próxima + 15 cm; contorno vira meio-fio/borda vertical.
SWW = {2: 3.2, 3: 3.0, 4: 2.8, 5: 2.2, 6: 2.0, 7: 2.0, 15: 2.0}      # classe -> largura da calçada (m)
_rk = {tuple(b[5][:4]): b for ck in chunks.values() for b in ck["b"] if b[0] < 8}
import recuo; log("prédios recuados para trás da calçada", recuo.aplica(chunks, SWW)[0])
for i, _p in enumerate(PADS):                                     # modo rápido: letreiro e toldo na fachada já recuada, não na antiga
    _b = _rk.get(tuple(_p[2][5][:4]))
    if _b and len(_b[5]) >= 6 and tuple(_b[5][:4]) != tuple(_p[2][5][:4]):
        BLD[i] = (Polygon(np.array(_b[5]).reshape(-1, 2)),) + tuple(BLD[i][1:])
log("vazios entre comércios fechados", lotes.junta(chunks, BLD))
CACHE.write_bytes(pickle.dumps((BLD, RL)))
_rst = shapely.STRtree(shapely.points(RS[:, 0], RS[:, 1]))
def road_y(x, z):                                        # cota da rua cuja BORDA está mais perto (não o eixo)
    x, z = np.asarray(x, float), np.asarray(z, float); P = shapely.points(x, z)
    i = _rst.query_nearest(P, return_distance=False, all_matches=False)[1]
    y = RS[i, 2] + 0.3
    a, b = _rst.query(P, predicate="dwithin", distance=15.0)
    if len(a):
        sc = np.hypot(RS[b, 0] - x[a], RS[b, 1] - z[a]) - RS[b, 3]
        o = np.lexsort((sc, a)); a, b = a[o], b[o]
        f = np.r_[True, a[1:] != a[:-1]]
        y[a[f]] = RS[b[f], 2] + 0.3
    return y
nsw = 0
_jobs = []
_pk = lambda p: (round(float(p[0]), 1), round(float(p[1]), 1))
_semc = {_pk(p) for v in chunks.values() for r in v.get("r", []) if (r[0] <= 1 or r[0] <= 8 and (r[2] & 96) == 96) and len(r[4]) >= 6 for p in ((r[4][0], r[4][2]), (r[4][-3], r[4][-1]))}   # pontas de via sem calçada
for key, ck in list(chunks.items()):
    ci, cj = map(int, key.split("_"))
    x0, z0 = GX0 + ci * CH, GZ0 + cj * CH
    _bx = shapely.box(x0 - 25, z0 - 25, x0 + CH + 25, z0 + CH + 25)
    outer, inner = [], []
    for di in (-1, 0, 1):
        for dj in (-1, 0, 1):
            for cls, w, fl, _, xyz, *_x in chunks.get(f"{ci + di}_{cj + dj}", {}).get("r", []):
                if len(xyz) < 6:
                    continue
                a3 = np.array(xyz).reshape(-1, 3); c2 = a3[:, [0, 2]]
                if not shapely.LineString(c2).intersects(_bx):
                    continue
                if fl & 5:                    # ponte: sem calçada; recorta a vizinha só perto do chão. Acesso erguido: recorta sempre
                    if cls <= 9 or cls == 15:
                        _sa = np.r_[0, np.cumsum(np.hypot(*np.diff(c2, axis=0).T))]
                        low = (a3[:, 1] - ground(a3[:, 0], a3[:, 2]) < 2.5) | (not fl & 1) | (_sa < 20) | (_sa > _sa[-1] - 20)   # pontas: o arremate da calçada vizinha não cobre o tabuleiro
                        for rr in np.split(np.arange(len(low)), np.nonzero(np.diff(low.astype(int)))[0] + 1):
                            if low[rr[0]] and len(rr) >= 2:
                                inner.append((c2[rr], w / 2))
                    continue
                if cls in SWW and (fl & 96) != 96:
                    outer.append((c2, w / 2 + SWW[cls], 0 if not fl & 96 else (1 if fl & 64 else -1), bool(fl & 4), (_pk(c2[0]) in _semc, _pk(c2[-1]) in _semc)))   # 1 = só esquerda (sem calçada à direita)
                if cls <= 9 or cls in (15, 16):           # 16 = trilho do trem: a calçada para nele
                    inner.append((c2, w / 2, cls == 16))
    if outer:
        _jobs.append((key, x0, z0, CH, outer, inner, [p for p in lotes.PISOS if p.intersects(_bx)]))
log("calçadas: preparo", len(_jobs), "chunks")
import os, __main__, concurrent.futures as _cf, calcadas
_mf = getattr(__main__, "__file__", None)
if _mf:
    del __main__.__file__                     # processos filhos (spawn) não re-executam este script
try:
    with _cf.ProcessPoolExecutor(max_workers=max(1, (os.cpu_count() or 2) // 2)) as _ex:
        _res = list(_ex.map(calcadas.chunk, _jobs, chunksize=4))
finally:
    if _mf:
        __main__.__file__ = _mf
log("calçadas: geometria em paralelo ok")
_cota = lotes.Cota(RS)
for key, T, E, _lt in _res:
    if _lt:
        chunks[key].update(lotes.malha(_lt, _cota, ground))
    if T is None:
        continue
    ck = chunks[key]
    # vértices únicos (x, z a 0,1 m) + índices; cota calculada só uma vez por vértice
    Q = np.rint(T * 10).astype(np.int64) + 1_000_000; KEY = Q[:, 0] * 10_000_000 + Q[:, 1]   # deslocado: chave sempre positiva
    UK, I = np.unique(KEY, return_inverse=True)
    V = (np.column_stack([UK // 10_000_000, UK % 10_000_000]) - 1_000_000) / 10.0
    VY = road_y(V[:, 0], V[:, 1]) + 0.15
    ck["swv"] = np.column_stack([V[:, 0], np.round(VY, 2), V[:, 1]]).ravel().tolist()
    ck["swi"] = I.ravel().astype(int).tolist()
    if len(E):                                               # arestas = pares de índices dos vértices (todos estão no contorno)
        def _ix(xz):
            k_ = (np.rint(xz[:, 0] * 10).astype(np.int64) + 1_000_000) * 10_000_000 + np.rint(xz[:, 1] * 10).astype(np.int64) + 1_000_000
            j_ = np.clip(np.searchsorted(UK, k_), 0, len(UK) - 1)
            return np.where(UK[j_] == k_, j_, -1)
        ia, ib = _ix(E[:, :2]), _ix(E[:, 2:])
        ok_ = (ia >= 0) & (ib >= 0) & (ia != ib)
        ck["swe"] = np.column_stack([ia[ok_], ib[ok_]]).ravel().tolist()
        ck["swb"] = np.round(np.minimum(VY - 0.3, ground(V[:, 0], V[:, 1]) - 0.2), 2).tolist()   # cota da base da borda
    nsw += len(T) // 3
log("calçadas: triângulos", nsw)

# ---------------------------------------------------------------- linhas de transmissão (Overture/OSM power_line)
# torre treliçada em cada vértice da linha; altura pela tensão; cabos pelas pontas das mísulas (modelo em web/js/streetscape.js)
# pontas da torre (fração da altura): 6 condutores em 3 níveis dos dois lados + para-raios no topo
TIPS6 = [(-0.2, 0.62), (0.2, 0.62), (-0.24, 0.75), (0.24, 0.75), (-0.2, 0.88), (0.2, 0.88)]
TIPS3 = [(-0.24, 0.75), (0.24, 0.75), (-0.2, 0.88)]
TOP = [(0.0, 1.0)]
ntw = nwr = 0
for g, tags in duckdb.sql(f"select geometry, source_tags from '{RAW}/infrastructure.parquet' where class = 'power_line'").fetchall():
    tags = dict(tags or {})
    line = proj(shapely.from_wkb(g))
    if not AREA_BUF.intersects(line):
        continue
    kv = max([int(v) for v in str(tags.get("voltage", "88000")).split(";") if v.isdigit()] or [88000]) / 1000
    h = 28 if kv <= 88 else 34 if kv <= 138 else 42 if kv <= 230 else 52
    c = np.array(line.coords)
    tips = (TIPS6 if str(tags.get("cables", "3")) in ("6", "12") or "2" == str(tags.get("circuits")) else TIPS3) + TOP
    W = []
    for i, (x, z) in enumerate(c):
        a_, b_ = c[max(i - 1, 0)], c[min(i + 1, len(c) - 1)]
        tx, tz = b_ - a_; tl = math.hypot(tx, tz) or 1; tx, tz = tx / tl, tz / tl
        px, pz = -tz, tx                                         # mísulas perpendiculares à linha
        y = float(ground(x, z))
        if shapely.contains_xy(AREA_BUF, x, z):
            chunk(x, z).setdefault("pt", []).extend([r1(x), r1(y), r1(z), round(math.atan2(-pz, px), 3), h]); ntw += 1
        W.append([(x + px * ax * h, y + ay * h, z + pz * ax * h) for ax, ay in tips])
    for i in range(len(W) - 1):
        mx, mz = (c[i] + c[i + 1]) / 2
        if not shapely.contains_xy(AREA_BUF, mx, mz):
            continue
        ck = chunk(mx, mz).setdefault("pw", [])
        for p0, p1 in zip(W[i], W[i + 1]):
            ck.extend([r1(v) for v in (*p0, *p1)]); nwr += 1
log("linhas de transmissão: torres", ntw, "vãos de cabo", nwr)

# ---------------------------------------------------------------- textura do chão
TW = 8192
TH = int(TW * (GZ1 - GZ0) / (GX1 - GX0))
sx = TW / (GX1 - GX0)
tex = lambda x, z: list(zip(((np.asarray(x) - GX0) * sx).tolist(), ((np.asarray(z) - GZ0) * sx).tolist()))
# densidade de prédios (blend grama -> urbano)
dens = np.zeros((TH // 16 + 1, TW // 16 + 1), np.float32)
for ck in chunks.values():
    for b in ck["b"]:
        dens[min(int((b[5][1] - GZ0) * sx / 16), dens.shape[0] - 1), min(int((b[5][0] - GX0) * sx / 16), dens.shape[1] - 1)] += 1
for _ in range(3):
    dens = win(dens, 3).mean(axis=(2, 3))
dens = np.clip(dens / 1.5, 0, 1)
dimg = np.array(Image.fromarray((dens * 255).astype(np.uint8)).resize((TW, TH), Image.BILINEAR), np.float32)[..., None] / 255
grass, urban = np.array([104, 124, 62], np.float32), np.array([150, 140, 122], np.float32)
img = Image.fromarray((grass * (1 - dimg) + urban * dimg).astype(np.uint8))
dr = ImageDraw.Draw(img)
COL = {"forest": (58, 82, 40), "wood": (58, 82, 40), "shrub": (84, 104, 52), "grass": (110, 134, 66),
       "wetland": (92, 110, 70), "swamp": (92, 110, 70), "meadow": (122, 138, 74), "sand": (196, 180, 140),
       "bare_rock": (140, 130, 120), "park": (92, 128, 60), "village_green": (100, 132, 62), "pitch": (86, 150, 70),
       "farmland": (134, 140, 80), "garden": (96, 130, 62), "industrial": (138, 134, 126), "commercial": (146, 140, 132),
       "retail": (146, 140, 132), "cemetery": (110, 126, 84), "golf_course": (100, 150, 70), "military": (120, 128, 90),
       "university": (150, 140, 120), "school": (150, 140, 120), "recreation_ground": (100, 136, 64), "playground": (160, 140, 110),
       "construction": (160, 136, 104), "greenfield": (126, 132, 76), "track": (170, 100, 80), "orchard": (90, 120, 56)}


def fill(layer, where=""):
    for g, cls in geoms(f"select geometry, class from '{RAW}/{layer}.parquet' where geometry is not null {where}"):
        if cls not in COL or g.geom_type not in ("Polygon", "MultiPolygon"):
            continue
        for p in getattr(g, "geoms", [g]):
            p = proj(p)
            if p.bounds[2] < GX0 or p.bounds[0] > GX1 or p.bounds[3] < GZ0 or p.bounds[1] > GZ1:
                continue
            dr.polygon(tex(*np.array(p.exterior.coords).T), fill=COL[cls])


fill("land"); fill("land_use")
for _x, _z in zip(*[((_gx[:, 0] - GX0) * sx).tolist(), ((_gx[:, 1] - GZ0) * sx).tolist()]):      # canteiro entre pistas: grama
    dr.ellipse([_x - 0.8, _z - 0.8, _x + 0.8, _z + 0.8], fill=COL["grass"])
WATER = (62, 86, 96)
for g, cls in geoms(f"select geometry, class from '{RAW}/water.parquet' where geometry is not null"):
    for p in getattr(g, "geoms", [g]):
        p = proj(p)
        if p.geom_type == "Polygon":
            dr.polygon(tex(*np.array(p.exterior.coords).T), fill=WATER)
            for hole in p.interiors:
                dr.polygon(tex(*np.array(hole.coords).T), fill=COL["grass"])
        elif p.geom_type == "LineString":
            dr.line(tex(*np.array(p.coords).T), fill=WATER, width=max(1, int({"river": 25, "canal": 8}.get(cls, 3) * sx)))
log("textura", TW, TH)

# pista que ficou acima do terreno (vizinha mais baixa colada): muro de arrimo na borda (flag 4; o cliente só desenha onde passa de 0,6 m)
_nm = _ns_ = 0; _LATE = set()                                   # registros que ganharam muro aqui (já têm calçada)
for _ck in chunks.values():
    for _r in _ck["r"]:
        if _r[2] & 5 or not (_r[0] <= 8 or _r[0] == 15):
            continue
        _a = np.array(_r[4], float).reshape(-1, 3)
        if len(_a) < 2:
            continue
        _al = _a[:, 1] - ground(_a[:, 0], _a[:, 2])               # mesmo critério do cliente (eixo > 0,6 m acima do chão em 2 pontos seguidos)
        if (np.minimum(_al[1:], _al[:-1]) > 1.5).any():           # desnível alto: muro com mureta; menor: lateral da pista (cliente)
            _r[2] |= 4; _nm += 1; _LATE.add(id(_r))
            if len(_r) < 6 and id(_r) in RECRI:                  # muro tardio também abre onde a borda está dentro de outra pista
                _ri, _run = RECRI[id(_r)]; _m = _side(_ri)
                if _m is not None and _m[_run].any():
                    _r.append(_m[_run].tolist()); _ns_ += 1
log("pistas com muro de arrimo na borda", _nm, "com lado aberto em cruzamento", _ns_)
# talude de grama na borda (Street View: junções e alças em desnível são taludes com defensa metálica, não muros):
# por ponto e lado, rampa 1:1,5 da borda até o terreno ou até a borda da pista vizinha mais baixa (gore). Muro de
# arrimo só onde não cabe talude (mais íngreme que 2:1 ou > 8 m) em trecho contínuo de 6 m ou mais.
# registro[6] = [recuo, (alcance, cota do pé) esq, (alcance, cota do pé) dir por ponto]; alcance -1 = muro
_SV_ = [to_xz(np.array([v_["sem_trilha"][1]]), np.array([v_["sem_trilha"][0]])) for v_ in VIAS if "sem_trilha" in v_]; _ncl = 0
_fr = [int(r_) for r_ in _dr] + [r_ for r_ in RG if fam(RG[r_][4]) == "rail"]; _fl = [shapely.LineString(RG[r_][1]) for r_ in _fr]
_fxb = [l_.buffer(WID[r_] / 2 + 0.1, cap_style="flat") for l_, r_ in zip(_fl, _fr)]; _fxt = shapely.STRtree(_fxb)
_nso = 0
for _ck in chunks.values():
    nv_ = []
    for _r in _ck["r"]:
        if _r[2] & 1 or not 9 <= _r[0] <= 14:
            nv_.append(_r); continue
        a_ = np.array(_r[4], float).reshape(-1, 3); L_ = shapely.LineString(a_[:, [0, 2]])
        if any(L_.distance(shapely.Point(float(x_[0]), float(z_[0]))) < 4 for x_, z_ in _SV_):
            _ncl += 1; continue
        s_ = np.r_[0, np.cumsum(np.hypot(*np.diff(a_[:, [0, 2]], axis=0).T))]; cut_ = []
        for j in _fxt.query(L_, predicate="intersects"):
            rj = _fr[j]; P_ = L_.intersection(_fxb[j]).centroid
            if P_.is_empty: continue
            sj_ = _fl[j].project(P_); dy_ = float(np.interp(sj_, SS[rj], RG[rj][2])) - float(np.interp(L_.project(P_), s_, a_[:, 1]))
            if abs(dy_) < 1.5 or dy_ > 0 and not RG[rj][3][min(int(np.searchsorted(SS[rj], sj_)), len(SS[rj]) - 1)]: cut_.append(_fxb[j])
        if not cut_:
            nv_.append(_r); continue
        _ncl += 1
        for g_ in getattr(L_.difference(shapely.union_all(cut_)), "geoms", [L_.difference(shapely.union_all(cut_))]):
            if g_.length < 5: continue
            c_ = np.array(g_.coords); y_ = np.interp([L_.project(shapely.Point(q_)) for q_ in c_], s_, a_[:, 1])
            nv_.append([_r[0], _r[1], _r[2], _r[3], [v_ for q_, h_ in zip(c_, y_) for v_ in (r1(q_[0]), round(float(h_), 2), r1(q_[1]))]])
    _ck["r"] = nv_
import calcadas; _nso = calcadas.soltas(chunks.values(), ground)   # pedaço solto de travessia, no ar sobre o canteiro: laje que não existe
log("trilhas recortadas na guia da pista", _ncl, "pedaços soltos no ar removidos", _nso)
_drt = np.array([ri for ri in RG if fam(RG[ri][4]) != "rail" and RG[ri][4] != "steps" and not any("is_tunnel" in f["values"] for f in rows[ri][3] or [])])   # pistas + calçadas/trilhas: talude para na borda
_dlt = [shapely.LineString(RG[ri][1]) for ri in _drt]
_rbp = np.array([L_.buffer(WID[ri] / 2, cap_style="flat") for ri, L_ in zip(_drt, _dlt)], dtype=object); _rbt = shapely.STRtree(_rbp)
_TT = np.arange(0.5, 12.01, 0.5)
_ntal = _nmur = _nfal = 0
for _ck in chunks.values():
    for _r in _ck["r"]:
        if _r[2] & 1 or not (_r[0] <= 8 or _r[0] == 15) or id(_r) not in RECRI:
            continue
        _a = np.array(_r[4], float).reshape(-1, 3); _n = len(_a)
        if _n < 2:
            continue
        _ri = RECRI[id(_r)][0]
        _c = _a[:, [0, 2]]; _d = np.gradient(_c, axis=0); _d /= np.maximum(np.hypot(_d[:, 0], _d[:, 1]), 1e-6)[:, None]
        _nl = np.column_stack([_d[:, 1], -_d[:, 0]])                         # esquerda (bit 1), igual ao cliente
        _sw = SWW.get(_r[0], 0.0) if ((not _r[2] & 4 or id(_r) in _LATE) and not _r[2] & 96) else 0.0   # calçada: talude começa fora dela
        _o0 = _r[1] / 2 + _sw
        _sm = _r[5] if len(_r) > 5 and _r[5] is not None else [0] * _n
        _out = np.zeros((_n, 4)); _out[:, 1] = _out[:, 3] = _a[:, 1]          # sem talude: pé = topo
        _any = False
        for _k, _sd in ((0, 1), (1, -1)):
            _E = _c + _nl * _sd * _o0
            _alt = _a[:, 1] - ground(_E[:, 0], _E[:, 1])
            _need = (_alt > 0.6) & ~((np.array(_sm) & (1 if _sd > 0 else 2)) > 0)
            if not _need.any():
                continue
            _any = True
            _ix = np.nonzero(_need)[0]
            _P = _E[_ix, None, :] + _nl[_ix, None, :] * _sd * _TT[None, :, None]        # raio para fora
            _g = ground(_P[..., 0], _P[..., 1]); _yl = _a[_ix, 1:2] - _TT[None, :] / 1.5
            _hit = _yl <= _g
            _tf = np.where(_hit.any(1), _TT[np.argmax(_hit, 1)], np.inf)
            _tf = np.where(np.isinf(_tf) & (_yl[:, -1] + _TT[-1] / 1.5 - _g[:, -1] <= _TT[-1]), _TT[-1], _tf)   # vale fundo: talude até 1:1
            # pista vizinha no caminho do talude
            _ray = shapely.linestrings(np.stack([_E[_ix], _E[_ix] + _nl[_ix] * _sd * 12.0], 1))
            _ia, _ib = _rbt.query(_ray, predicate="intersects")
            _ok = _drt[_ib] != _ri; _ia, _ib = _ia[_ok], _ib[_ok]
            _dh = np.full(len(_ix), np.inf); _yh = np.zeros(len(_ix)); _hf = np.zeros(len(_ix), bool)
            if len(_ia):
                _Ep = shapely.points(_E[_ix][_ia])
                _dd = shapely.distance(_Ep, shapely.intersection(_ray[_ia], _rbp[_ib]))
                _hp = _E[_ix][_ia] + _nl[_ix][_ia] * _sd * _dd[:, None]
                for q_, (ia_, ib_, dq_) in enumerate(zip(_ia, _ib, _dd)):
                    if dq_ < _dh[ia_]:
                        rj_ = int(_drt[ib_]); L_ = _dlt[ib_]
                        _dh[ia_] = dq_; _yh[ia_] = np.interp(L_.project(shapely.Point(_hp[q_])), SS[rj_], RG[rj_][2])
                        _hf[ia_] = fam(RG[rj_][4]) == "foot"
            _y = _a[_ix, 1]
            _rc = np.where(np.isfinite(_tf), _tf, -1.0)
            _yb = ground(_E[_ix, 0] + _nl[_ix, 0] * _sd * np.maximum(_rc, 0), _E[_ix, 1] + _nl[_ix, 1] * _sd * np.maximum(_rc, 0))
            _rd = _dh < np.where(np.isfinite(_tf), _tf, 12.0)                   # pista antes do pé do talude
            _up = _rd & (_yh > _y - 0.25)                                       # vizinha no mesmo nível ou acima: faixa até ela
            _rc = np.where(_rd, _dh, _rc); _yb = np.where(_rd, np.minimum(_yh, _y), _yb)
            _rc = np.where(_rd & ~_up & ~_hf & (_y - _yh > 2 * _dh + 0.3) & (_y - _yh > 1.5), -1.0, _rc)  # mais íngreme que 2:1: muro (calçada/trilha: talude íngreme)
            _rc = np.where(_up & (_dh < 0.05), 0.0, _rc)
            # muro só em trecho contínuo >= 6 m; trechos curtos viram talude íngreme até a vizinha/terreno
            _full = np.zeros(_n); _full[_ix] = _rc
            _fy = _a[:, 1].copy(); _fy[_ix] = _yb
            _lv = VLAT.get(_ri, (None, None))[_k]                              # lateral vista no Street View (vias.json)
            if _lv == "muro":
                _full[_ix] = -1.0
            elif _lv == "aberto":
                _full[_ix] = 0.0
            # falha curta (< 12 m) onde o terreno encosta na borda: segue a lateral dos vizinhos (sem abertura no muro/talude)
            _sf = np.r_[0, np.cumsum(np.hypot(*np.diff(_c, axis=0).T))]; _livre = (np.array(_sm) & (1 if _sd > 0 else 2)) == 0
            for _run in np.split(np.arange(_n), np.nonzero(np.diff(_need.astype(int)))[0] + 1):
                _i0, _i1 = _run[0] - 1, _run[-1] + 1
                if _need[_run[0]] or not _livre[_run].all():
                    continue
                if _i0 >= 0 and _i1 < _n and _sf[_i1] - _sf[_i0] < 12 and _full[_i0] * _full[_i1] > 0:
                    _full[_run] = np.interp(_sf[_run], _sf[[_i0, _i1]], _full[[_i0, _i1]])
                    _fy[_run] = np.minimum(np.interp(_sf[_run], _sf[[_i0, _i1]], _fy[[_i0, _i1]]), _a[_run, 1]); _nfal += 1
                elif len(_run) == 1 and _lv == "muro":                       # ponta de trecho com muro
                    _j = _i1 if _i0 < 0 else _i0
                    if 0 <= _j < _n and _full[_j] < 0: _full[_run] = -1.0; _fy[_run] = _fy[_j]; _nfal += 1
            _dF = np.full(_n, np.inf); _dF[_ix] = _dh; _yF = np.zeros(_n); _yF[_ix] = _yh
            _w = _full < 0
            _s = np.r_[0, np.cumsum(np.hypot(*np.diff(_c, axis=0).T))]
            for _run in np.split(np.arange(_n), np.nonzero(np.diff(_w.astype(int)))[0] + 1):
                if _w[_run[0]] and _s[_run[-1]] - _s[_run[0]] < 15 and _lv != "muro":
                    _w[_run] = False
            _sh = (_full < 0) & ~_w
            if _sh.any():
                _vz = np.isfinite(_dF[_sh])
                _full[_sh] = np.where(_vz, _dF[_sh], 12.0)
                _fp = _E[_sh] + _nl[_sh] * _sd * _full[_sh, None]
                _fy[_sh] = np.where(_vz, np.minimum(_yF[_sh], _a[_sh, 1]), ground(_fp[:, 0], _fp[:, 1]))
            # talude não passa por cima de pista mais baixa (cruzamento oblíquo): esse trecho fica com a lateral comum
            _sg = np.nonzero((_full[:-1] > 0) & (_full[1:] > 0))[0]
            if len(_sg):
                _ft = _E + _nl * _sd * np.maximum(_full, 0)[:, None]
                _qd = shapely.buffer(shapely.polygons(np.stack([_E[_sg], _E[_sg + 1], _ft[_sg + 1], _ft[_sg]], 1)), -0.3)
                _qa, _qb = _rbt.query(_qd, predicate="intersects")
                _ok2 = (_drt[_qb] != _ri) & ~shapely.is_empty(_qd[_qa]); _qa, _qb = _qa[_ok2], _qb[_ok2]
                for qa_, qb_ in zip(_qa, _qb):
                    rj_ = int(_drt[qb_]); c_ = shapely.centroid(shapely.intersection(_qd[qa_], _rbp[qb_]))
                    if shapely.is_empty(c_):
                        continue
                    yj_ = np.interp(_dlt[qb_].project(c_), SS[rj_], RG[rj_][2])
                    if yj_ < min(_fy[_sg[qa_]], _fy[_sg[qa_] + 1]) - 0.3:
                        _full[_sg[qa_]] = _full[_sg[qa_] + 1] = 0; _fy[_sg[qa_]] = _a[_sg[qa_], 1]; _fy[_sg[qa_] + 1] = _a[_sg[qa_] + 1, 1]
            # bico entre duas pistas elevadas: pé do talude junto (2 m) de outra pista no mesmo nível -> ilha aterrada no nível delas
            _gp = np.nonzero(_full > 0)[0]
            if len(_gp):
                _ft = _E[_gp] + _nl[_gp] * _sd * _full[_gp, None]
                _ga, _gb = _rbt.query(shapely.buffer(shapely.points(_ft), 2.0), predicate="intersects")
                _gy = np.full(len(_gp), -np.inf)                            # vizinha mais alta junto do pé
                for ga_, gb_ in zip(_ga, _gb):
                    rj_ = int(_drt[gb_])
                    if rj_ != _ri:
                        _gy[ga_] = max(_gy[ga_], np.interp(_dlt[gb_].project(shapely.Point(_ft[ga_])), SS[rj_], RG[rj_][2]))
                _gs = _gy > _a[_gp, 1] - 0.6                                # mesmo nível (pista irmã do bico), não a rua de baixo
                _fy[_gp[_gs]] = np.minimum(_gy[_gs], _a[_gp[_gs], 1]) - 0.05
            _b0 = (_full > 0) & (_full < 1) & (shapely.distance(shapely.points(_E), _MUR) < 1.0)   # muro de blocos na borda: sem lasca de talude na frente dele
            _full[_b0] = 0; _fy[_b0] = _a[_b0, 1]
            _out[:, 2 * _k] = _full; _out[:, 2 * _k + 1] = _fy
            _nmur += int(_w.sum())
            if _w.any():
                _r[2] |= 4                                                  # muro de verdade: buildBridges desenha
        if _any and (_out[:, [0, 2]] != 0).any():
            while len(_r) < 6:
                _r.append(None)
            _r.append([round(_o0, 2)] + [round(float(v), 1) for v in _out.ravel()]); _ntal += 1
log("taludes de grama na borda: pistas", _ntal, "pontos com muro de arrimo", _nmur, "falhas curtas fechadas", _nfal)
def _estais(lm):
    """Arco da Inovação: rumo do tabuleiro no arco (o arco fica perpendicular) e âncoras dos estais nas bordas dos tabuleiros."""
    if lm["id"] != "arco":
        return {}
    pts = []
    for ck in chunks.values():
        for r in ck["r"]:
            if not r[2] & 1:
                continue
            a = np.array(r[4], float).reshape(-1, 3)
            d = np.hypot(a[:, 0] - lm["x"], a[:, 2] - lm["z"])
            if d.min() > 70:
                continue
            t = np.gradient(a[:, [0, 2]], axis=0); t /= np.maximum(np.hypot(t[:, 0], t[:, 1]), 1e-6)[:, None]
            for i in np.nonzero(d < 70)[0]:
                pts.append((d[i], a[i], t[i], r[1] / 2))
    if not pts:
        return {}
    d0, a0, t0, _ = min(pts, key=lambda q: q[0])
    anc = []
    for d, a, t, hw in pts:                                 # borda de cada lado, a cada ~6 m (pontos do registro têm ~4 m)
        if 8 < d < 62:
            for sd in (1, -1):
                anc.append([r1(a[0] + t[1] * sd * (hw - 0.3)), r1(a[1] + 1.2), r1(a[2] - t[0] * sd * (hw - 0.3))])
    # pés do arco: os dois pilares de 100 m que o Overture cadastra como prédios (posição real); sem eles, perpendicular ao tabuleiro
    pe = [proj(g).centroid for (g,) in geoms(f"""select geometry from '{RAW}/buildings.parquet' where height >= 90
        and bbox.xmin < {lm['lon'] + .0008} and bbox.xmax > {lm['lon'] - .0008} and bbox.ymin < {lm['lat'] + .0008} and bbox.ymax > {lm['lat'] - .0008}""")]
    if len(pe) == 2:
        (xa, za), (xb, zb) = (pe[0].x, pe[0].y), (pe[1].x, pe[1].y)
        h = math.hypot(xb - xa, zb - za) / 2
        return {"x": (xa + xb) / 2, "z": (za + zb) / 2, "rotY": float(math.atan2(-(zb - za), xb - xa)), "deck": r1(a0[1]),
                "anc": anc[::2], "pes": [r1(-h), r1(h)]}
    return {"rotY": float(math.atan2(t0[0], t0[1])), "deck": r1(a0[1]), "anc": anc[::2]}


# ---------------------------------------------------------------- saída
_na = 0
for _ck in chunks.values():                                       # árvore dentro do rio/córrego sai
    if _ck.get("t"):
        _T = np.array(_ck["t"], float).reshape(-1, 5); _in = shapely.contains_xy(_AGUA_GEO, _T[:, 0], _T[:, 2])
        _na += int(_in.sum()); _ck["t"] = _T[~_in].ravel().tolist()
log("árvores fora d'água", _na)
# árvore x pista final (larguras e taludes já ajustados): no asfalto sai; na calçada ou no talude o pé vai para a superfície
# (sem tronco enterrado sob pista erguida); sob tabuleiro de ponte, só se a copa passar por baixo
_QP, _QK, _QI = [], [], []
for _r in (r_ for ck_ in chunks.values() for r_ in ck_["r"]):
    if not (_r[0] <= 8 or _r[0] == 15):
        continue
    _a = np.array(_r[4], float).reshape(-1, 3)
    if len(_a) < 2:
        continue
    _t = np.diff(_a[:, [0, 2]], axis=0); _l = np.maximum(np.hypot(_t[:, 0], _t[:, 1]), 1e-6); _t /= _l[:, None]
    _nl = np.column_stack([_t[:, 1], -_t[:, 0]]); _hw = _r[1] / 2
    _tal = _r[6] if len(_r) > 6 and _r[6] else None
    _o0 = _tal[0] if _tal else _hw + (0 if _r[2] & 101 else SWW.get(_r[0], 0))
    for i in range(len(_a) - 1):
        P0, P1 = _a[i, [0, 2]], _a[i + 1, [0, 2]]
        _hq = _hw + (5.0 if _r[2] & 1 else 0.0)                           # ponte: copa não encosta no tabuleiro (5 m de folga)
        _QP.append(shapely.buffer(shapely.LineString([P0, P1]), _hq, quad_segs=4))   # ponta redonda: cobre a cunha das curvas
        _QK.append(1 if _r[2] & 1 else 0); _QI.append((_r, i, 0, 0))
        if _r[2] & 1:
            continue
        for k, sd in ((0, 1), (1, -1)):
            if _o0 > _hw + 0.1:
                _QP.append(shapely.Polygon([P0 + _nl[i] * sd * _hw, P1 + _nl[i] * sd * _hw, P1 + _nl[i] * sd * _o0, P0 + _nl[i] * sd * _o0]))
                _QK.append(2); _QI.append((_r, i, k, sd))
            if _tal:
                ra, rb = _tal[1 + i * 4 + 2 * k], _tal[1 + (i + 1) * 4 + 2 * k]
                if ra > 0 or rb > 0:
                    _QP.append(shapely.Polygon([P0 + _nl[i] * sd * _o0, P1 + _nl[i] * sd * _o0,
                                                P1 + _nl[i] * sd * (_o0 + max(rb, 0)), P0 + _nl[i] * sd * (_o0 + max(ra, 0))]))
                    _QK.append(3); _QI.append((_r, i, k, sd))
_QP = np.array(_QP, dtype=object); _QK = np.array(_QK); _QT = shapely.STRtree(_QP)
_nr = _nu = 0
for _ck in chunks.values():
    if not _ck.get("t"):
        continue
    _T = np.array(_ck["t"], float).reshape(-1, 5); _del = np.zeros(len(_T), bool); _best = np.full(len(_T), 9)
    _ti, _qi = _QT.query(shapely.points(_T[:, 0], _T[:, 2]), predicate="within")
    for ti_, qi_ in sorted(zip(_ti, _qi), key=lambda v: _QK[v[1]] if _QK[v[1]] else 0):
        kq_ = _QK[qi_]; _r, i, k, sd = _QI[qi_]
        _a = np.array(_r[4][i * 3:i * 3 + 6], float).reshape(2, 3); P0, P1 = _a[0, [0, 2]], _a[1, [0, 2]]
        _tt = P1 - P0; _ll = max(np.hypot(*_tt), 1e-6); u_ = float(np.clip(np.dot(_T[ti_, [0, 2]] - P0, _tt) / _ll ** 2, 0, 1))
        yr_ = _a[0, 1] + (_a[1, 1] - _a[0, 1]) * u_
        if kq_ == 1:                                                     # sob ponte: copa abaixo do tabuleiro fica
            if _T[ti_, 1] + _T[ti_, 3] > yr_ - 1.0:
                _del[ti_] = True
        elif kq_ == 0:
            _del[ti_] = True
        elif _best[ti_] > kq_:
            _best[ti_] = kq_
            if kq_ == 2:
                yn_ = yr_ + 0.15
            else:
                _tal = _r[6]; o0 = _tal[0]; ra, rb = _tal[1 + i * 4 + 2 * k], _tal[1 + (i + 1) * 4 + 2 * k]
                fa, fb = _tal[2 + i * 4 + 2 * k], _tal[2 + (i + 1) * 4 + 2 * k]
                reach_ = max(ra + (rb - ra) * u_, 0.1); foot_ = min(fa + (fb - fa) * u_, yr_)
                lat_ = abs(float(np.dot(_T[ti_, [0, 2]] - P0, np.array([_tt[1], -_tt[0]]) / _ll)))
                yn_ = yr_ + (foot_ - yr_) * float(np.clip((lat_ - o0) / reach_, 0, 1))
            if abs(yn_ - _T[ti_, 1]) > 0.3:
                _T[ti_, 1] = round(yn_, 1); _nu += 1
    for _v in VIAS:                                                  # área sem árvores vista no Street View (vias.json "sem_arvores")
        if _v is VIAS[0]:                                             # nem no piso dos comércios e postos (copa de rua fica na calçada)
            _del |= shapely.contains_xy(lotes.AREA, _T[:, 0], _T[:, 2])
        if "sem_arvores" in _v:
            c_ = _v["sem_arvores"]; _bx = proj(shapely.box(min(c_[1], c_[3]), min(c_[0], c_[2]), max(c_[1], c_[3]), max(c_[0], c_[2])))
            _del |= shapely.contains_xy(_bx, _T[:, 0], _T[:, 2])
    _nr += int(_del.sum()); _ck["t"] = _T[~_del].ravel().tolist()
log("árvores: fora do asfalto/ponte", _nr, "pé ajustado à calçada/talude", _nu)
_ns = 0
for _ck in chunks.values():                                       # letreiro dentro de marco modelado sai (o modelo já representa o lugar)
    if _ck.get("sg"):
        _n0 = len(_ck["sg"]); _ck["sg"] = [g_ for g_ in _ck["sg"] if not _cl.contains(shapely.Point(g_[0], g_[2]))]; _ns += _n0 - len(_ck["sg"])
log("letreiros removidos sob marcos", _ns)
log("árvores dentro de prédio removidas", recuo.poda(chunks))
_sin = (OUT / "sinais.json").read_bytes() if (OUT / "sinais.json").exists() else None    # feito por sinais.py: não some na limpeza
shutil.rmtree(OUT, ignore_errors=True)
(OUT / "chunks").mkdir(parents=True)
if _sin:
    (OUT / "sinais.json").write_bytes(_sin)
img = img.filter(ImageFilter.GaussianBlur(0.9))                  # textura de ~3 m/px: sem escadinha nas bordas (córrego, manchas de uso do solo)
img.save(OUT / "ground.jpg", quality=88)
((H - HMIN) * 20).round().astype("<u2").tofile(OUT / "height.bin")
MASK.tofile(OUT / "mask.bin")
((FH - FMIN) * 2).round().astype("<u2").tofile(OUT / "far.bin")
import remates; log("remates", remates.aplica({tuple(map(int, str(k_).split("_"))): c_ for k_, c_ in chunks.items()}, VIAS, ground))
import livra; log("livra", livra.aplica(chunks))                       # torre e canto de prédio em cima do asfalto
# vizinhas de outro chunk perto de via erguida/ponte: o cliente enxerga a pista do lado na divisa (muro não atravessa, emenda sem quina)
_gs, _gi = [], []
for k, v in chunks.items():
    for n_, r_ in enumerate(v["r"]):
        if r_[0] <= 8 or r_[0] == 15:
            q_ = r_[4]
            for i in range(0, len(q_) - 5, 3):
                _gs.append(((q_[i], q_[i + 2]), (q_[i + 3], q_[i + 5]))); _gi.append((k, n_, i // 3))
_gl = shapely.linestrings(np.array(_gs)); _gt = shapely.STRtree(_gl); _own = {}
for i, (k, n_, _i) in enumerate(_gi):
    r_ = chunks[k]["r"][n_]
    if r_[2] & 773 or (len(r_) > 6 and r_[6]) or _i == 0 or _i == len(r_[4]) // 3 - 2:     # pontas de toda via: a emenda na divisa enxerga a vizinha
        _own.setdefault(k, []).append(i)
_ng = 0
for k, ids in _own.items():
    near = {}
    for j in np.unique(_gt.query(_gl[ids], predicate="dwithin", distance=14)[1]):
        if _gi[j][0] != k:
            near.setdefault(_gi[j][:2], set()).update((_gi[j][2] - 1, _gi[j][2], _gi[j][2] + 1))
    for (k2, n2), st in near.items():
        r_ = chunks[k2]["r"][n2]; m_ = len(r_[4]) // 3; ii = np.array(sorted(x for x in st if 0 <= x < m_ - 1))
        for run in np.split(ii, np.nonzero(np.diff(ii) > 1)[0] + 1):
            chunks[k].setdefault("g", []).append([*r_[:4], r_[4][int(run[0]) * 3:(int(run[-1]) + 2) * 3]]); _ng += 1
log("pistas vizinhas na divisa de chunk", _ng)
for k, v in chunks.items():
    (OUT / "chunks" / f"{k}.json").write_text(json.dumps(v, separators=(",", ":")), encoding="utf-8")
SPAWN = to_xz(-45.90689, -23.23863)   # Rua Goiânia, junto à Rua Icatú
meta = dict(cell=CELL, ch=CH, gx0=GX0, gz0=GZ0, nx=NX, nz=NZ, hmin=HMIN, hscale=0.05,
            far=dict(r=FR, c=FC, n=len(fx), hmin=FMIN, hscale=0.5), tex=[TW, TH],
            area=[[r1(x), r1(z)] for x, z in AREA.exterior.coords], barriers=barriers,
            chunks=sorted(chunks), names=names, rcls=RCLS, kinds=list(KIND), sty=STY,
            spawn=[r1(SPAWN[0]), r1(float(ground(*SPAWN))), r1(SPAWN[1])],
            landmarks=[dict(lm, y=round(float(ground(lm["x"], lm["z"])) + (0.3 if shapely.contains_xy(lotes.AREA, lm["x"], lm["z"]) else 0), 2), **_estais(lm)) for lm in LANDMARKS])
(OUT / "water.json").write_text(json.dumps(AGUA, separators=(",", ":")), encoding="utf-8")
(OUT / "meta.json").write_text(json.dumps(meta, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
import mapa_ruas; log("ruas do mapa", *mapa_ruas.gera(OUT))
log("ok", len(chunks), "chunks")
