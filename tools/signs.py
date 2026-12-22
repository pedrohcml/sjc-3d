# Executado dentro de build.py (usa BLD, RL, RCLS, chunk, ground, proj, geoms, RAW, r1, log).
# Placas de trânsito por regra (cruzamentos da Overture) e letreiros de fachada (lugares da Overture).
# Registro por chunk em "sg": [x, y, z, ang, w, h, tipo, texto, estilo]
#   tipo 0 letreiro de loja, 1 placa de rua, 2 PARE, 3 sentido obrigatório, 4 velocidade, 5 nome do prédio
#   ang: rumo da normal da face (tipos 0/2/4/5) ou do eixo da placa (1/3), atan2(x, z)
import re
import shapely.ops
from collections import defaultdict

sg = lambda x, z: chunk(x, z).setdefault("sg", [])
rank = lambda c: RCLS.index(c) if c in RCLS else 15
nrm = lambda v: v / (np.linalg.norm(v) or 1)
ABBR = [(r"^Avenida ", "Av. "), (r"^Rua ", "R. "), (r"^Travessa ", "Tv. "), (r"^Estrada ", "Estr. "), (r"^Rodovia ", "Rod. "),
        (r"\bDoutor\b", "Dr."), (r"\bProfessor\b", "Prof."), (r"\bEngenheiro\b", "Eng."), (r"\bPresidente\b", "Pres."),
        (r"\bCoronel\b", "Cel."), (r"\bGeneral\b", "Gen."), (r"\bSenador\b", "Sen."), (r"\bDeputado\b", "Dep.")]


def abbr(n):
    for a, b in ABBR:
        n = re.sub(a, b, n)
    return n


def add(x, z, y, ang, w, h, kind, text="", style=0):
    sg(x, z).append([r1(x), round(float(y), 2), r1(z), round(float(ang), 3), round(w, 2), round(h, 2), kind, text, style])


cnt = defaultdict(int)
SURF = [r[0].buffer(r[2] / 2 + 0.4, cap_style="flat") for r in RL if r[1] != "pedestrian"]
stree = shapely.STRtree(SURF)


def off_road(c, away):
    """Afasta o poste da pista (pistas duplas: o canto calculado cai na outra pista). None se não achar calçada."""
    away = nrm(away)
    for k in range(25):
        q = c + away * k
        if not len(stree.query(shapely.Point(*q).buffer(0.25), predicate="intersects")):
            return q
    return None


# ------------------------------------------------ cruzamentos: braços que saem de cada conector
nodes = defaultdict(list)
for ri, (line, cls, w, name, oneway, vmax, conns) in enumerate(RL):
    if cls in ("service", "pedestrian"):
        continue
    for c in conns:
        nodes[c["connector_id"]].append((ri, c["at"]))
plates_done = []                         # (ponto, nomes) para não repetir em pistas duplas
for cid, lst in nodes.items():
    arms = []
    for ri, at in lst:
        line, cls, w, name, oneway, vmax, _ = RL[ri]
        L = line.length; s = at * L
        p = np.array(line.interpolate(s).coords[0])
        for fwd in (False, True):
            if (fwd and at > 0.999) or (not fwd and at < 0.001):
                continue
            q = np.array(line.interpolate(min(L, s + 8) if fwd else max(0, s - 8)).coords[0])
            arms.append(dict(d=nrm(q - p), cls=cls, w=w, name=name, oneway=oneway, out=fwd, p=p, L=L))
    if len(arms) < 3:
        continue
    node = arms[0]["p"]
    if not AREA_BUF.contains(shapely.Point(*node)):
        continue
    major = min(rank(a["cls"]) for a in arms)
    wmaj = max(a["w"] for a in arms if rank(a["cls"]) == major)
    # placas com nome das ruas, na esquina entre as duas ruas de nomes diferentes mais perpendiculares
    named = sorted([a for a in arms if a["name"]], key=lambda a: rank(a["cls"]))
    best = None
    for a in named:
        for b in named:
            if a["name"] != b["name"]:
                c = abs(a["d"] @ b["d"])
                if best is None or c < best[0]:
                    best = (c, a, b)
    if best and best[0] < 0.7:
        _, a, b = best
        key = {a["name"], b["name"]}
        if not any(np.hypot(*(node - p0)) < 40 and k0 == key for p0, k0 in plates_done):
            plates_done.append((node, key))
            c = node + a["d"] * (b["w"] / 2 + 1.8) + b["d"] * (a["w"] / 2 + 1.8)
            c = off_road(c, a["d"] + b["d"])
            if c is None:
                continue
            g0 = float(ground(c[0], c[1]))
            add(c[0], c[1], g0 + 2.95, math.atan2(*a["d"]), 1.3, 0.3, 1, abbr(a["name"]))
            add(c[0], c[1], g0 + 2.6, math.atan2(*b["d"]), 1.3, 0.3, 1, abbr(b["name"]))
            cnt["rua"] += 2
    for a in arms:
        r = rank(a["cls"])
        t = -a["d"]                                   # sentido de quem chega ao cruzamento
        right = np.array([-t[1], t[0]])
        # PARE: rua local chegando numa via maior
        if 5 <= r <= 7 and major <= 4 and a["L"] > 25 and not (a["oneway"] and a["out"]):   # trecho curto = travessia do canteiro
            c = off_road(node + a["d"] * (wmaj / 2 + 2.5) + right * (a["w"] / 2 + 0.7), right)
            if c is not None:
              add(c[0], c[1], float(ground(c[0], c[1])) + 2.1, math.atan2(*a["d"]), 0.75, 0.75, 2)
              cnt["pare"] += 1
        # sentido obrigatório: começo de mão única saindo do cruzamento
        if a["oneway"] and a["out"] and r <= 7 and a["L"] > 25:
            rr = np.array([-a["d"][1], a["d"][0]])
            c = off_road(node + a["d"] * 3.5 + rr * (a["w"] / 2 + 0.8), rr)
            if c is not None:
              add(c[0], c[1], float(ground(c[0], c[1])) + 2.4, math.atan2(*a["d"]), 0.9, 0.45, 3)
              cnt["mao"] += 1

# ------------------------------------------------ velocidade máxima (Overture), a cada 500 m
for line, cls, w, name, oneway, vmax, _ in RL:
    if not vmax or rank(cls) > 6 or line.length < 120:
        continue
    L = line.length
    for fwd in ([True] if oneway else [True, False]):
        for s in np.arange(25, L - 20, 500):
            s0 = s if fwd else L - s
            p = np.array(line.interpolate(s0).coords[0])
            t = nrm(np.array(line.interpolate(min(L, s0 + 3) if fwd else max(0, s0 - 3)).coords[0]) - p)
            if not AREA_BUF.contains(shapely.Point(*p)):
                continue
            c = off_road(p + np.array([-t[1], t[0]]) * (w / 2 + 0.8), np.array([-t[1], t[0]]))
            if c is None:
                continue
            add(c[0], c[1], float(ground(c[0], c[1])) + 2.2, math.atan2(-t[0], -t[1]), 0.7, 0.7, 4, str(int(vmax)))
            cnt["vel"] += 1
log("placas de trânsito", dict(cnt))

# ------------------------------------------------ fachadas: letreiros de lojas e nomes de prédios
STY = [[0x1f3a5f, 0xffffff], [0xb3261e, 0xffffff], [0xf2c200, 0x1a1a1a], [0x1d7a46, 0xffffff], [0x111111, 0xffffff],
       [0xffffff, 0xb3261e], [0xffffff, 0x1f3a5f], [0xe86a10, 0xffffff], [0x5b2a86, 0xffffff], [0x2b2b2b, 0xd9c08a],
       [0xffffff, 0x1d7a46], [0x0b5fa5, 0xffe14d]]
CAT_STY = [("pharmacy", 3), ("bank", 0), ("financial", 0), ("restaurant", 1), ("eatery", 7), ("bakery", 2), ("bar", 4),
           ("fashion", 4), ("auto", 11), ("vehicle", 11), ("food", 5), ("supermarket", 5), ("worship", 6), ("religious", 6),
           ("learning", 6), ("school", 6), ("gym", 8), ("beauty", 8), ("pet", 10), ("hardware", 2), ("electronics", 0)]
STORE = ("store", "restaurant", "eatery", "bar", "bakery", "cafe", "bank", "pharmacy", "gym", "supermarket", "shopping",
         "auto", "vehicle", "hotel", "learning", "school", "worship", "gas_station", "pet", "food", "market", "laundry", "beauty")
btree = shapely.STRtree([b[0] for b in BLD])
road_sel = [r for r in RL if rank(r[1]) <= 7 or r[1] == "pedestrian"]
road_lines = [r[0] for r in road_sel]
rtree = shapely.STRtree(road_lines)
used = defaultdict(list)                 # (prédio, aresta) -> intervalos ocupados


def facade(bi, toward):
    """Aresta do prédio bi mais voltada para o ponto 'toward': (p0, dir, comprimento, normal externa)."""
    poly = BLD[bi][0]
    ring = np.array(poly.exterior.coords)
    best = None
    for k in range(len(ring) - 1):
        p0, p1 = ring[k], ring[k + 1]
        e = p1 - p0; L = float(np.hypot(*e))
        if L < 2.5:
            continue
        d = e / L; n = np.array([d[1], -d[0]]); m = (p0 + p1) / 2
        if poly.contains(shapely.Point(*(m + n * 0.3))):
            n = -n
        v = toward - m; dist = float(np.hypot(*v))
        score = (n @ v) / (dist or 1) - dist / 60
        if (n @ v) / (dist or 1) > 0.3 and (best is None or score > best[0]):
            best = (score, k, p0, d, L, n)
    return best


def place_sign(bi, pt, w, h, y, kind, text, style, esq=False):
    q = rtree.query_nearest(shapely.Point(*pt), max_distance=80)
    if not len(q):
        return False
    rp = shapely.ops.nearest_points(road_lines[q[0]], shapely.Point(*pt))[0]
    f = facade(bi, np.array([rp.x, rp.y]))
    if not f:
        return False
    _, k, p0, d, L, n = f
    w = min(w, L - 0.4)
    if w < 1.0:
        return False
    t = float(np.clip((pt - p0) @ d, w / 2 + 0.2, L - w / 2 - 0.2))
    iv = used[(bi, k)]
    for a, b in sorted(iv):                       # empurra para o primeiro vão livre
        if t + w / 2 > a - 0.3 and t - w / 2 < b + 0.3:
            t = b + 0.3 + w / 2
    if t + w / 2 > L - 0.1 and esq:               # à direita não cabe: primeiro vão livre à esquerda
        t = float(np.clip((pt - p0) @ d, w / 2 + 0.2, L - w / 2 - 0.2))
        for a, b in sorted(iv, reverse=True):
            if t + w / 2 > a - 0.3 and t - w / 2 < b + 0.3:
                t = a - 0.3 - w / 2
    if t + w / 2 > L - 0.1 or t - w / 2 < 0.05:
        return False
    iv.append((t - w / 2, t + w / 2))
    c = p0 + d * t + n * 0.12
    add(c[0], c[1], y, math.atan2(*n), w, h, kind, text, style)
    return True


done_names = set()
# ------------------------------------------------ detalhes conferidos no Street View (overrides.json)
hx = lambda c: int(c, 16)
WALL_KIND = {"muro": 8, "grade": 9}
for i, (poly, base, h, bname, ov) in enumerate(BLD):
    if not ov:
        continue
    c = np.array(poly.centroid.coords[0])
    for sgn in ov.get("letreiros", []):                    # [texto, fundo, letra, (altura da base)]
        STY.append([hx(sgn[1]), hx(sgn[2])])
        y = base + (sgn[3] if len(sgn) > 3 else (3.4 if h >= 5 else max(2.3, h - 0.6)))
        if place_sign(i, c, float(np.clip(0.34 * len(sgn[0]) + 0.6, 1.4, 12)), 0.9, y, 0, sgn[0], len(STY) - 1, True):
            cnt["sv_letreiro"] += 1
    if "refeito" in ov:                                      # fileira refeita: faixas, coberturas, postes e textos medidos no Street View
        for x_ in ov["refeito"].get("caixas", []):           # "l": linha da frente (esq. -> dir. de quem olha), "e": quanto avança; "xz": contorno
            if "l" in x_:
                a_, b_ = np.array(x_["l"], float); n_ = nrm(np.array([-(b_ - a_)[1], (b_ - a_)[0]])); R_ = [a_, b_, b_ + n_ * x_["e"], a_ + n_ * x_["e"]]
            else: R_ = x_["xz"]
            g_ = Polygon(R_); r_ = np.array(g_.exterior.coords)[:-1]; r_ = r_[::-1] if g_.exterior.is_ccw else r_
            chunk(*c)["b"].append([8 if x_.get("solido") else 10, round(base + x_["y"], 2), x_["h"], 0, 0, [round(float(v), 2) for v in r_.ravel()], hx(x_["cor"])])
        for x_ in ov["refeito"].get("textos", []):
            a_, b_ = np.array(x_["l"], float); n_ = nrm(np.array([-(b_ - a_)[1], (b_ - a_)[0]])); m_ = a_ + (b_ - a_) * x_["pos"] + n_ * (x_.get("e", 0) + 0.06)
            STY.append([-1, hx(x_["c"])]); add(m_[0], m_[1], base + x_["y"], math.atan2(*n_), x_["w"], x_["h"], 0, x_["t"], len(STY) - 1); cnt["sv_letreiro"] += 1
        continue
    q = rtree.query_nearest(shapely.Point(*c), max_distance=80)
    if not len(q):
        continue
    road = road_sel[int(q[0])]
    rp = shapely.ops.nearest_points(road[0], shapely.Point(*c))[0]
    if "topo" in ov:                                         # faixa colorida no alto da fachada
        ring_ = np.array(largest(poly.buffer(0.15, join_style="mitre")).exterior.coords)[:-1]
        chunk(*c)["b"].append([8, r1(base + h - 1.8), 2.0, 0, 0, [r1(v) for v in ring_.ravel()], hx(ov["topo"])])
    if "toldo" in ov:                                        # toldo na fachada da rua, sob o letreiro
        f = facade(i, np.array([rp.x, rp.y]))
        if f:
            _, k, p0, d, L, n = f
            m = p0 + d * L / 2 + n * 0.12
            STY.append([hx(ov["toldo"]), 0])
            add(m[0], m[1], base + 2.95, math.atan2(*n), L - 0.4, 1.3, 7, "", len(STY) - 1)
            cnt["toldo"] += 1
    if "muro" in ov:                                         # muro/grade no alinhamento do lote
        tipo, mh, mc = ov["muro"]
        s0 = road[0].project(rp)
        a0 = np.array(road[0].interpolate(max(0, s0 - 2)).coords[0]); a1 = np.array(road[0].interpolate(min(road[0].length, s0 + 2)).coords[0])
        t = nrm(a1 - a0); nn = np.array([-t[1], t[0]])
        r0 = np.array([rp.x, rp.y])
        if (c - r0) @ nn < 0:
            nn = -nn
        off = road[2] / 2 + 2.6                              # meio-fio + calçada
        prj = (np.array(poly.exterior.coords) - r0) @ t
        lo, hi = prj.min() - 1.5, prj.max() + 1.5
        if (c - r0) @ nn < off + 0.5:                        # prédio colado na calçada: sem muro
            continue
        wl = shapely.LineString([r0 + nn * off + t * lo, r0 + nn * off + t * hi])
        wl = wl.difference(shapely.union_all([SURF[j] for j in stree.query(wl, predicate="intersects")]))   # abre onde uma rua ou acesso cruza o alinhamento
        for w_ in getattr(wl, "geoms", [wl]):
            if w_.length < 1:
                continue
            P0, P1 = (np.array(q) for q in (w_.coords[0], w_.coords[-1]))
            ringw = [P0, P1, P1 + nn * 0.2, P0 + nn * 0.2]
            g0 = float(min(ground(*P0), ground(*P1))) - 0.2
            mid = (P0 + P1) / 2
            chunk(mid[0], mid[1])["b"].append([WALL_KIND[tipo], r1(g0), round(float(mh) + 0.2, 2), 0, 0,
                                               [r1(v) for v in np.array(ringw).ravel()], hx(mc)])
            cnt["muro"] += 1
# muros contínuos ao longo de trechos de rua (mirantes, terrenos vazios), sem prédio associado
_raw = json.loads((ROOT / "tools/overrides.json").read_text(encoding="utf-8"))
SIDE = {"N": (0, -1), "S": (0, 1), "L": (1, 0), "O": (-1, 0)}       # z cresce para o sul
for mw in _raw.get("_muros_rua", []):
    segs = [r for r in road_sel if r[3] == mw["rua"]]
    for line, cls, w, *_ in segs:
        x0, x1 = [(v + 45.88) * 102352 for v in sorted(mw["lon"])] if "lon" in mw else (-1e9, 1e9)      # corte exato: muros e portões vizinhos se encostam
        z0, z1 = [float(to_xz(-45.88, v)[1]) for v in sorted(mw["lat"], reverse=True)] if "lat" in mw else (-1e9, 1e9)   # avenida norte-sul
        cl = line.intersection(shapely.box(x0, z0, x1, z1))
        cl = max(getattr(cl, "geoms", [cl]), key=lambda q: q.length)
        if cl.is_empty or cl.length < 0.5:
            continue
        pts = np.array(cl.segmentize(1.5).coords)
        keep = np.ones(len(pts), bool)
        if keep.sum() < 2:
            continue
        idx = np.nonzero(keep)[0]
        sx, sz = SIDE[mw["lado"]]
        for a, b in zip(idx[:-1], idx[1:]):
            if b != a + 1:
                continue
            t = nrm(pts[b] - pts[a]); nn = np.array([-t[1], t[0]])
            if nn @ (sx, sz) < 0:
                nn = -nn
            off = w / 2 + 2.6
            P0, P1 = pts[a] + nn * off, pts[b] + nn * off
            if "lat" in mw and any(s[3] == mw["rua"] and s[0].intersects(shapely.LineString([P0, P0 + nn * 45])) for s in segs):   # a outra mão está desse lado: é o canteiro, não a beira
                continue
            ringw = [P0, P1, P1 + nn * 0.2, P0 + nn * 0.2]
            if len(stree.query(shapely.Polygon(ringw).buffer(0.3), predicate="intersects")):   # nunca dentro de uma pista (curvas e cruzamentos)
                continue
            gs = float(ground(*(pts[a] + pts[b]) / 2))          # topo medido a partir da rua (vira arrimo se o lote é mais baixo)
            g0 = min(gs, float(min(ground(*P0), ground(*P1)))) - 0.2
            chunk(*(P0 + P1) / 2)["b"].append([WALL_KIND[mw["tipo"]], r1(g0), round(gs + mw["h"] - g0, 2), 0, 0,
                                               [r1(v) for v in np.array(ringw).ravel()], hx(mw["cor"])])
            cnt["muro"] += 1
        for k, sgn in enumerate(mw.get("letreiros", [])):          # texto pintado no meio do muro, voltado para a rua
            m = idx[len(idx) * (k + 1) // (len(mw["letreiros"]) + 1)]
            t = nrm(pts[min(m + 1, len(pts) - 1)] - pts[max(m - 1, 0)]); nn = np.array([-t[1], t[0]])
            if nn @ (sx, sz) < 0:
                nn = -nn
            c = pts[m] + nn * (w / 2 + 2.6 - 0.02)
            STY.append([hx(sgn[1]), hx(sgn[2])])
            add(c[0], c[1], float(ground(*pts[m])) + mw["h"] * 0.6, math.atan2(*-nn), min(14, 0.3 * len(sgn[0]) + 1), 0.8, 0, sgn[0], len(STY) - 1)
            cnt["sv_letreiro"] += 1
import lotes                                                   # divisas entre comércios vizinhos (lotes.json)
for m_ in lotes.MUROS:
    P0, P1 = m_["xz"]; nn = nrm(np.array([-(P1 - P0)[1], (P1 - P0)[0]])) * 0.1; n_ = max(1, int(np.hypot(*(P1 - P0)) // 6))
    for k in range(n_):                                          # trechos curtos acompanham o chão
        a, b = P0 + (P1 - P0) * k / n_, P0 + (P1 - P0) * (k + 1) / n_
        g0 = float(min(ground(*a), ground(*b)))
        chunk(*(a + b) / 2)["b"].append([m_.get("tipo", 8), r1(g0), round(m_["h"] + 0.3, 2), 0, 0, [r1(v) for v in np.array([a - nn, b - nn, b + nn, a + nn]).ravel()], hx(m_["cor"])])
        if "cor2" in m_:                                         # metade de cima de outra cor
            w_ = chunk(*(a + b) / 2)["b"]; q_ = w_[-1]; h_ = round(q_[2] * 0.55, 2)
            w_.append([8, round(q_[1] + h_, 2), round(q_[2] - h_, 2), 0, 0, q_[5], hx(m_["cor2"])]); q_[2] = h_
        cnt["divisa"] += 1
log("Street View", {k: cnt[k] for k in ("sv_letreiro", "toldo", "muro")})
for i, (poly, base, h, bname, _) in enumerate(BLD):            # nomes de prédios (placa na entrada)
    if bname and h >= 6 and 3 <= len(bname) <= 40:
        c = np.array(poly.centroid.coords[0])
        if place_sign(i, c, min(5, 0.2 * len(bname) + 0.5), 0.4, base + 2.7, 5, bname, 9):
            cnt["predio"] += 1; done_names.add(bname.lower())
SEM_LETREIRO = [x.lower() for x in _raw.get("_sem_letreiro", [])]   # lugares da Overture sem placa real
for g, name, cat, conf in geoms(f"""select geometry, names.primary, basic_category, confidence from '{RAW}/places.parquet'
        where names.primary is not null and confidence >= 0.5 order by confidence desc"""):
    name = name.strip()
    if len(name) < 2 or name.lower() in done_names or any(x in name.lower() for x in SEM_LETREIRO):
        continue
    pt = np.array(to_xz(g.x, g.y))
    q = btree.query_nearest(shapely.Point(*pt), max_distance=15)
    if not len(q):
        continue
    bi = int(q[0]); poly, base, h, _, ov = BLD[bi]
    if ov and "letreiros" in ov:                # letreiros conferidos no Street View mandam
        continue
    cat = cat or ""
    if h < 3 or not (any(s in cat for s in STORE) or (h <= 8 and conf >= 0.7)):
        continue
    if len(name) > 30:
        name = name[:29].rstrip() + "…"
    style = next((s for kw, s in CAT_STY if kw in cat), int(h01(name) * len(STY)))
    y = base + (3.4 if h >= 5 else max(2.3, h - 0.6))
    if place_sign(bi, pt, float(np.clip(0.34 * len(name) + 0.6, 1.6, 9)), 0.9, y, 0, name, style):
        cnt["loja"] += 1
log("letreiros", {k: cnt[k] for k in ("predio", "loja")})
