"""Estacionamentos: pátio de asfalto contínuo no nível dos corredores, com vagas pintadas e canteiro nas árvores (no lugar de "ruas" com meio-fio e grama).
Contornos e corredores do Overture; exceções vistas no satélite em estac.json. Roda sobre o mapa pronto (build.py --rapido) e pode rodar de novo."""
import json, pathlib, numpy as np, shapely
import lotes, passeio, shopping, terra
from common import to_xz
ROOT = pathlib.Path(__file__).parent
FLAG = 32768                                                 # registro de via dentro de pátio: sem sarjeta nem talude (markings.js)
MEIO, FUNDO, LARG = 3.0, 4.7, 2.5                            # meia largura do corredor, comprimento e largura da vaga (m)
SWW = {2: 3.2, 3: 3.0, 4: 2.8, 5: 2.2, 6: 2.0, 7: 2.0, 15: 2.0}
partes = lambda g: [p for p in getattr(g, "geoms", [g]) if p.geom_type == "Polygon" and p.area > 0.5]
abre = lambda g, r: g.buffer(-r, join_style="mitre").buffer(r, join_style="mitre")


def fontes():
    """[(contorno, tipo)] do Overture e linhas dos corredores, em metros do mapa"""
    import duckdb
    c = duckdb.connect(); c.execute("load spatial"); raw = ROOT.parent / "data/raw"
    m = lambda b: shapely.make_valid(shapely.transform(shapely.from_wkb(bytes(b)), lambda a: np.column_stack(to_xz(a[:, 0], a[:, 1]))))
    P = [(m(g), dict(t or {})) for g, t in c.execute(f"select st_aswkb(geometry), source_tags from '{raw / 'infrastructure.parquet'}' where class='parking'").fetchall()]
    A = [m(g) for g, in c.execute(f"select st_aswkb(geometry) from '{raw / 'segments.parquet'}' where class='service' and subclass='parking_aisle'").fetchall()]
    P = [(g, "terra" if t.get("surface") in ("unpaved", "ground", "gravel") else "", t.get("parking")) for g, t in P if g.area > 40 and t.get("parking") not in ("underground", "multi-storey", "rooftop", "garage_boxes")]
    B = [m(g) for g, in c.execute(f"select st_aswkb(geometry) from '{raw / 'buildings.parquet'}' where class in ('carport', 'roof')").fetchall()]
    return P, A, [g for b in B for g in partes(b) if g.area > 10]


def cobertura(g, y):
    """cobertura de vaga: laje fina a 2,6 m e postes no eixo a cada 6 m (peças de classe 10: sem colisão)"""
    R = np.array(shapely.oriented_envelope(g).exterior.coords)[:4]; R = R if np.hypot(*(R[1] - R[0])) >= np.hypot(*(R[2] - R[1])) else R[[1, 2, 3, 0]]
    e = shapely.LineString([(R[0] + R[3]) / 2, (R[1] + R[2]) / 2]); t = float(y.max()) + 2.6; ring = lambda q: np.round(np.array(shapely.orient_polygons(q, exterior_cw=True).exterior.coords)[:-1], 2).ravel().tolist()
    ps = [e.interpolate(s) for s in np.linspace(1, max(e.length - 1, 1), max(2, int(e.length // 6) + 1))]
    return [[10, round(t, 2), .22, 0, 50, ring(g), 0xe4e6e4]] + [[10, round(float(y.min()) - .3, 2), round(t - float(y.min()) + .3, 2), 0, 50, ring(p.buffer(.13, quad_segs=1)), 0x8f979c] for p in ps]



def fila(linha, off, F, ocup):
    """vagas a 90° ao longo da linha, de off a off+FUNDO para um lado (sinal de off): [canto de dentro a, b, canto de fora b, a] de cada uma que cabe"""
    L = linha.length; n = int(L // LARG); sg = np.sign(off)
    if not n: return np.zeros((0, 4, 2))
    s = (L - n * LARG) / 2 + np.arange(n + 1) * LARG; p = shapely.get_coordinates(shapely.line_interpolate_point(linha, s))
    d = np.gradient(p, axis=0); d /= np.maximum(np.hypot(*d.T), 1e-6)[:, None]; nrm = np.c_[d[:, 1], -d[:, 0]] * sg
    a, b = p + nrm * abs(off), p + nrm * (abs(off) + FUNDO)
    Q = np.stack([a[:-1], a[1:], b[1:], b[:-1]], 1); G = shapely.polygons(Q); miolo = shapely.buffer(G, -0.15)
    ok = shapely.is_valid(G) & (np.hypot(*(Q[:, 1] - Q[:, 0]).T) > 2.2) & (np.hypot(*(Q[:, 2] - Q[:, 3]).T) > 2.2) & shapely.covers(F, miolo)
    if len(ocup): ok[shapely.STRtree(miolo).query(ocup, predicate="intersects")[1]] = False
    for r in np.split(np.arange(n), np.nonzero(np.diff(ok.astype(int)))[0] + 1):   # uma vaga solta não é fileira
        if ok[r[0]] and len(r) < 2: ok[r] = False
    return Q[ok]


def virtuais(g):
    """corredores para pátio sem corredor mapeado: paralelos ao lado maior, módulo de 15,4 m"""
    R = np.array(shapely.oriented_envelope(g).exterior.coords)[:4]; u, v = R[1] - R[0], R[3] - R[0]
    if np.hypot(*u) < np.hypot(*v): u, v = v, u
    W = np.hypot(*v); M = 2 * (MEIO + FUNDO); v = v / W; n = max(1, int(W // M)); o = R[0]
    if W < M: return [shapely.LineString([o + v * (W - MEIO - FUNDO), o + v * (W - MEIO - FUNDO) + u])] if W > 7 else []
    f = (W - n * M) / 2 + M / 2
    return [shapely.LineString([o + v * (f + k * M), o + v * (f + k * M) + u]) for k in range(n)]


class Cota:
    """altura do asfalto do pátio: a das vias de dentro; perto da rua, a da calçada dela, se a diferença for pequena"""
    def __init__(self, dentro, fora):                         # listas de (pontos x y z, meia largura, id)
        S = [np.c_[q[:-1], q[1:], np.full(len(q) - 1, h), np.full(len(q) - 1, i), np.full(len(q) - 1, e)] for L, e in ((dentro, 0), (fora, .15)) for q, h, i in L]
        self.S = np.concatenate(S); self.T = shapely.STRtree(shapely.linestrings(self.S[:, [[0, 2], [3, 5]]]))
        self.d = self.S[:, 8] == 0; self.D = shapely.STRtree(self.T.geometries[self.d]) if self.d.any() else None; self.iD = np.nonzero(self.d)[0]

    def y(self, b, x, z):
        S = self.S[b]; dx, dz = S[:, 3] - S[:, 0], S[:, 5] - S[:, 2]
        t = np.clip(((x - S[:, 0]) * dx + (z - S[:, 2]) * dz) / (dx * dx + dz * dz + 1e-9), 0, 1)
        return S[:, 1] + (S[:, 4] - S[:, 1]) * t + S[:, 8], np.maximum(np.hypot(S[:, 0] + dx * t - x, S[:, 2] + dz * t - z) - S[:, 6], 0)

    def __call__(self, x, z):
        x, z = np.atleast_1d(np.asarray(x, float)), np.atleast_1d(np.asarray(z, float))
        if len(x) > 20000: return np.concatenate([self(x[i:i + 20000], z[i:i + 20000]) for i in range(0, len(x), 20000)])   # memória: cada ponto olha todas as vias a 40 m
        P = shapely.points(x, z); S = self.S
        k = self.T.nearest(P); yr = self.y(k, x, z)[0]
        if self.D is not None:
            i, j = self.D.query_nearest(P, max_distance=60, all_matches=False); yr[i] = self.y(self.iD[j], x[i], z[i])[0]   # referência: via de dentro
        y = yr.copy(); a, b = self.T.query(P, predicate="dwithin", distance=40.0); v, d = self.y(b, x[a], z[a])
        k = self.d[b] | (np.abs(v - yr[a]) < 1.2); a, b, v, d = a[k], b[k], v[k], d[k]
        o = np.lexsort((d, S[b, 7], a)); a, b, v, d = a[o], b[o], v[o], d[o]
        if len(a):
            f = np.r_[True, (a[1:] != a[:-1]) | (S[b[1:], 7] != S[b[:-1], 7])]; a, v, w = a[f], v[f], 1 / (d[f] + 0.1) ** 2
            s = np.bincount(a, w, len(x)); m = s > 0; y[m] = np.bincount(a, w * v, len(x))[m] / s[m]
        return y


def ilhas(chunks, A):
    """ilha de grama entre vias (remates.py) que caiu dentro de pátio pavimentado sai: ficava por cima do asfalto e das vagas"""
    n = 0; shapely.prepare(A)
    for ck in chunks.values():
        g = [shapely.polygons(np.array(f[1], float).reshape(-1, 3, 3)[:, :, [0, 2]]) for f in ck.get("il", [])]
        k = [f[0] != 24 or shapely.area(shapely.intersection(q, A)).sum() < .5 * shapely.area(q).sum() for f, q in zip(ck.get("il", []), g)]
        if not all(k): n += len(k) - sum(k); ck["il"] = [f for f, v in zip(ck["il"], k) if v]
    return n


def aplica(chunks, H, meta, BLD=None):
    """H (grade de altura) é alterado no lugar; o piso e as vagas entram em cada chunk (pv/pi/pe/pb, vg)"""
    CH, C, GX, GZ = meta["ch"], meta["cell"], meta["gx0"], meta["gz0"]
    P, A, B = fontes(); TA = shapely.STRtree(A); R = []            # R: (registro, pontos, linha)
    for ck in chunks.values():
        for k in ("pv", "pi", "pe", "pb", "pk", "vg"): ck.pop(k, None)
        for r in ck.get("r", []):
            r[2] &= ~FLAG
            if (r[0] <= 8 or r[0] == 15) and len(r[4]) > 5: q = np.array(r[4], float).reshape(-1, 3); R.append((r, q, shapely.LineString(q[:, [0, 2]])))
    LR = np.array([l for *_, l in R]); cls = np.array([r[0] for r, *_ in R]); fl = np.array([r[2] for r, *_ in R]); w = np.array([r[1] for r, *_ in R], float)
    meio = shapely.line_interpolate_point(LR, .5, normalized=True); eh = np.zeros(len(R), bool)
    eh[TA.query(meio, predicate="dwithin", distance=0.6)[0]] = True; eh &= cls == 8
    TR = shapely.STRtree(LR)
    # ---- via sem nome dentro de estacionamento, desenhada como rua com calçada: é corredor
    pol = shapely.union_all([g for g, _, s in P if s != "street_side"]); shapely.prepare(pol); vira = []
    for i in np.unique(TR.query(partes(pol), predicate="intersects")[1]):
        r = R[i][0]
        if cls[i] in (5, 6, 7, 15) and r[3] < 0 and not fl[i] & 5 and LR[i].intersection(pol).length > .6 * LR[i].length: vira.append(LR[i].buffer(w[i] / 2 + 2.6)); r[0] = cls[i] = 8; r[1] = w[i] = 4; r[2] |= 96; fl[i] |= 96; eh[i] = True
    if vira:                                                          # e a calçada dela sai
        k = np.array([c in SWW for c in cls]) & (fl & 96 != 96); fica = shapely.STRtree(shapely.buffer(LR[k], w[k] / 2 + 3.3)); vira = shapely.STRtree(vira)
        for ck in chunks.values():
            if not ck.get("swi"): continue
            v = np.array(ck["swv"], float).reshape(-1, 3)[:, [0, 2]]
            for nome, m_ in (("swi", 3), ("swe", 2)):
                t = np.array(ck.get(nome) or [], int).reshape(-1, m_)
                if len(t): c = shapely.points(v[t].mean(1)); a = np.zeros(len(t), bool); a[vira.query(c, predicate="within")[0]] = True; a[fica.query(c, predicate="within")[0]] = False; ck[nome] = t[~a].ravel().tolist()
    TIPOS = [(shapely.Point(to_xz(lo, la)), t, (la, lo)) for la, lo, t in json.loads((ROOT / "estac.json").read_text(encoding="utf-8"))["tipos"]]
    for p, t, _ in TIPOS:
        if t == "corredor": k = TR.query(p, predicate="dwithin", distance=45); eh[k[cls[k] == 8]] = True
    # ---- contornos: polígonos do mapa + corredores soltos com as vagas dos dois lados
    base = shapely.union_all(shapely.buffer(LR[eh & (fl & 5 == 0)], MEIO + FUNDO + .3, cap_style="flat")).buffer(4, join_style="mitre").buffer(-4, join_style="mitre")
    pol = shapely.union_all([g for g, *_ in P]); L = [(g, t, s) for g, t, s in P] + [(g, "", 0) for g in partes(base.difference(pol.buffer(1))) if g.area > 150]
    for p, t, onde in TIPOS:
        if t == "corredor": continue
        d = [g.distance(p) for g, *_ in L]; k = [i for i, v in enumerate(d) if v < .1 and L[i][2] != 0] or [i for i, v in enumerate(d) if v < 100 and L[i][2] == 0]   # polígono do mapa ou, sem ele, os corredores soltos em volta
        assert k, ("estac.json: nenhum pátio em", onde)
        for i in k: L[i] = (L[i][0], t, L[i][2])
    # ---- cobertura de vaga que o mapa-base desenha como prédio fechado
    G = shapely.union_all([g for g, t, _ in L if t != "fora"]); shapely.prepare(G); COB = [g for g in B if G.contains(g.representative_point())]; TC = shapely.STRtree(COB)
    def eh_cob(r): i = TC.query(r, predicate="intersects"); return any(COB[j].intersection(r).area > .5 * max(r.area, COB[j].area) for j in i)
    for ck in chunks.values(): ck["b"] = [b for b in ck["b"] if b[0] >= 8 or not eh_cob(shapely.make_valid(shapely.Polygon(np.array(b[5]).reshape(-1, 2))))]
    if BLD is not None: BLD[:] = [b for b in BLD if not eh_cob(shapely.make_valid(b[0]))]
    TB = [shapely.make_valid(shapely.Polygon(np.array(b[5]).reshape(-1, 2))) for ck in chunks.values() for b in ck["b"] if b[0] < 8]; TB = shapely.STRtree(TB)
    sw = []
    for ck in chunks.values():
        if ck.get("swi"): v = np.array(ck["swv"], float).reshape(-1, 3)[:, [0, 2]]; sw.append(shapely.polygons(v[np.array(ck["swi"]).reshape(-1, 3)]))
    TS = shapely.STRtree(np.concatenate(sw)); lot = {}
    rua = ((cls >= 2) & (cls < 8) | (cls == 15)) & (fl & 5 == 0); PAS = passeio.faixas(LR, w, rua, fl & 5 == 0, TS)   # calçada da rua até a cerca dos shoppings
    for tipo in ("", "sem_vaga", "terra"):
        G = shapely.union_all([g for g, t, _ in L if t == tipo])
        if tipo == "":                                                # nesga de até 7 m entre pátio, via interna e prédio também é pavimentada
            sv = LR[(cls == 8) & (fl & 5 == 0)]; TV = shapely.STRtree(sv); nv_ = []
            for g in partes(G):
                U = shapely.union_all([g, *shapely.buffer(sv[TV.query(g, predicate="dwithin", distance=7)], 2, cap_style="flat"), *TB.geometries[TB.query(g, predicate="dwithin", distance=9)]]).intersection(g.buffer(9))
                nv_.append(g.union(U.buffer(3.5, join_style="mitre").buffer(-3.5, join_style="mitre")))
            G = shapely.union_all(nv_)
        for g in partes(G):
            tira = [lotes.AREA, shopping.FOSSO, *(q for q in PAS if q.intersects(g))] + [b.buffer(.05) for b in TB.geometries[TB.query(g, predicate="intersects")]] + list(shapely.buffer(TS.geometries[TS.query(g, predicate="intersects")], .01))
            for i in TR.query(g, predicate="dwithin", distance=25):
                r, q, l = R[i]
                if cls[i] == 8 and not fl[i] & 5: continue
                if fl[i] & 1 and q[:, 1].min() - np.median(q[:, 1]) > -9 and not l.intersects(g): continue
                tira.append(l.buffer(w[i] / 2 + (0.05 if cls[i] in SWW and fl[i] & 96 != 96 else 1.2), cap_style="flat"))   # calçada da rua já saiu acima; sem calçada, sobra a beira
                if len(r) > 6 and r[6]:                              # talude da rua
                    t = np.array(r[6][1:], float).reshape(-1, 4); m = max(t[:, 0].max(), t[:, 2].max(), 0); m and tira.append(l.buffer(min(r[6][0] + m, 14), cap_style="flat"))
            g = abre(shapely.make_valid(g.difference(shapely.union_all(tira))), .6).simplify(.1)
            for p in partes(g):
                if p.area > 45: lot.setdefault(tipo, []).append(p)
    if shopping.CALCADA:                                              # calçada do Vale Sul: o que sobra entre os pátios e a parede
        g = shopping.CALCADA["area"].difference(shapely.union_all([shopping.FOSSO, *PAS] + [p for v in lot.values() for p in v] + list(shapely.buffer(LR[(cls < 8) & (fl & 1 == 0)], w[(cls < 8) & (fl & 1 == 0)] / 2 + 3.5))))
        k = (cls == 8) & (fl & 5 == 0); g = [p for p in partes(shapely.make_valid(g.difference(shapely.union_all(shapely.buffer(LR[k], w[k] / 2 - .3, cap_style="flat"))))) if p.area > 4]
        for p in g: lot.setdefault("calcada" if p.distance(shopping.CALCADA["predio"]) < 3 else "sem_vaga", []).append(p)   # do outro lado da via é asfalto
    todos = [(p, t) for t, v in lot.items() for p in v]; ALL = shapely.union_all([p for p, _ in todos]); shapely.prepare(ALL)
    todos = [(p, t) for t in lot for p in partes(shapely.union_all(lot[t]))]
    # ---- vias de dentro
    dentro = np.zeros(len(R), bool)
    for i in np.unique(TR.query(shapely.STRtree(partes(ALL)).geometries, predicate="intersects")[1]):
        if cls[i] == 8 and not fl[i] & 5: dentro[i] = eh[i] or LR[i].intersection(ALL).length > .5 * LR[i].length
    for i in np.nonzero(eh | dentro)[0]:
        r = R[i][0]; r[2] |= FLAG
        if dentro[i] and len(r) > 6 and LR[i].intersection(ALL).length > .8 * LR[i].length: del r[6:]
    for i in np.unique(TR.query(partes(ALL), predicate="dwithin", distance=10)[1]):   # rua local ao lado de pátio não tem defensa
        if cls[i] in (5, 6, 7, 8, 15) and not fl[i] & 1: R[i][0][2] |= 24576
    um = [(R[i][1], w[i] / 2, i) for i in np.nonzero((cls == 8) & (fl & 5 == 0))[0] if LR[i].distance(ALL) < 1]
    ou = [(R[i][1], w[i] / 2 + SWW.get(cls[i], 0) * .5, i) for i in np.unique(TR.query(partes(ALL), predicate="dwithin", distance=12)[1]) if cls[i] != 8 and not fl[i] & 5]
    cota = Cota(um, ou)
    for i in np.nonzero(dentro)[0]:                                   # a faixa desce ou sobe para o piso que se vê: o carro andava na cota antiga dela, num degrau invisível
        r, q, _ = R[i]; q[:, 1] = np.round(cota(q[:, 0], q[:, 2]), 2); r[4] = q.ravel().tolist()
    cota = Cota(um, ou); cr = Cota([], [(R[i][1], w[i] / 2, i) for i in np.nonzero(rua)[0] if PAS and LR[i].distance(shapely.union_all(PAS)) < 45])
    # ---- árvores: canteiro de 1,6 m; as do meio do corredor saem
    vias = shapely.STRtree(shapely.buffer(LR, w / 2 + .8, cap_style="flat")); CU = shapely.union_all(COB); iv = np.nonzero(dentro)[0]; TD = shapely.STRtree(LR[iv]); PT = []; cor = shapely.union_all([LR[i].buffer(w[i] / 2 + 1.2, cap_style="flat") for i in np.nonzero(dentro)[0]]); shapely.prepare(cor); nt = 0
    for ck in chunks.values():
        if not ck.get("t"): continue
        t = np.array(ck["t"], float).reshape(-1, 5); k = shapely.contains_xy(ALL, t[:, 0], t[:, 2]); t, k = (lambda m: (t[m], k[m]))(~shapely.contains_xy(CU, t[:, 0], t[:, 2]))
        if not k.any(): continue
        x = k & shapely.contains_xy(cor, t[:, 0], t[:, 2])
        for i in np.nonzero(x)[0]:                                    # árvore de beira de "rua" vai para o fundo das vagas, onde ficam de verdade
            l = LR[iv[TD.nearest(shapely.Point(t[i, 0], t[i, 2]))]]; a = np.array(l.interpolate(l.project(shapely.Point(t[i, 0], t[i, 2]))).coords[0]); d = t[i, [0, 2]] - a; b = a + d / (np.hypot(*d) or 1) * (MEIO + FUNDO)
            if ALL.contains(shapely.Point(b).buffer(1)) and not len(vias.query(shapely.Point(b), predicate="within")) and all(np.hypot(b[0] - u, b[1] - v) > 6 for u, v in PT[-400:]): t[i, [0, 2]] = np.round(b, 1); x[i] = False; PT.append(t[i, [0, 2]].tolist())
        k &= ~x; nt += int(x.sum()); t[k, 1] = np.round(cota(t[k, 0], t[k, 2]) - .1, 1); PT += [p for p in t[k][:, [0, 2]].tolist() if p not in PT[-400:]]; ck["t"] = t[~x].ravel().tolist()
    c = np.array(PT, float).reshape(-1, 2); pit = shapely.box(c[:, 0] - .8, c[:, 1] - .8, c[:, 0] + .8, c[:, 1] + .8); TP = shapely.STRtree(pit)
    for g in COB:
        c = g.centroid; k = f"{int((c.x - GX) // CH)}_{int((c.y - GZ) // CH)}"; q = np.array(g.exterior.coords)
        if k in chunks: chunks[k]["b"] += [b for n, b in enumerate(cobertura(g, cota(q[:, 0], q[:, 1]))) if not n or not len(vias.query(shapely.Point(b[5][:2]), predicate="within"))]   # poste nunca no corredor
    # ---- vagas
    V = []; tris = {}; nv = 0
    for p, t in todos:
        ids = [i for i in TR.query(p, predicate="intersects") if cls[i] == 8]; cov = vias.geometries[ids]
        buracos = shapely.union_all(TP.geometries[TP.query(p, predicate="intersects")]) if len(PT) else shapely.Polygon()
        q = []
        if t == "":
            F = p.difference(shapely.union_all([*shopping.JARDIM, *vias.geometries[vias.query(p, predicate="intersects")], buracos.buffer(.05)])); shapely.prepare(F); oc = []
            L_ = [shapely.line_merge(shapely.union_all([LR[i] for i in ids if eh[i] == e])) for e in (True, False)]
            ln = [l for g in L_ for l in getattr(g, "geoms", [g]) if l.geom_type == "LineString" and l.length > 5]
            for l in ln + [None]:
                if l is None:                                        # sobra grande sem corredor: fileiras paralelas ao lado maior
                    resto = shapely.difference(p, shapely.union_all([*oc, *(x.buffer(MEIO + 1) for x in ln)])); vv = [x for g in partes(abre(resto, 3.5)) if g.area > 180 for x in virtuais(g)]
                else: vv = [l]
                for x in vv:
                    for off in (MEIO, -MEIO):
                        c = fila(x, off, F, oc)
                        if len(c): q.append(c); oc += list(shapely.polygons(c))
                    if l is None: oc.append(x.buffer(MEIO - .1, cap_style="flat"))
        q = np.concatenate(q) if q else np.zeros((0, 4, 2)); nv += len(q); V.append(q)
        # piso: até 0,3 m por baixo das vias e 5 cm por baixo das vagas; em quadros da grade do terreno, para assentar como ele
        f = p.difference(shapely.union_all([*shapely.buffer(LR[ids], w[ids] / 2 - .3, cap_style="flat"), *shapely.buffer(shapely.polygons(q), -.05, join_style="mitre"), buracos]))
        borda = p.difference(buracos).boundary; shapely.prepare(f)
        x0, z0, x1, z1 = p.bounds; I, J = np.meshgrid(np.arange(int((x0 - GX) // C), int((x1 - GX) // C) + 1), np.arange(int((z0 - GZ) // C), int((z1 - GZ) // C) + 1)); I, J = I.ravel(), J.ravel()
        bx = shapely.box(GX + I * C, GZ + J * C, GX + I * C + C, GZ + J * C + C); k = shapely.intersects(f, bx)
        for i, j, g in zip(I[k], J[k], shapely.intersection(f, bx[k])):
            D = tris.setdefault(f"{int(i * C // CH)}_{int(j * C // CH)}", ([], [], []))
            for pg in partes(g):
                for r in getattr(shapely.constrained_delaunay_triangles(pg), "geoms", []): D[0].append(np.array(r.exterior.coords)[:3]); D[1].append({"terra": 1, "calcada": 2}.get(t, 0))
        for l in getattr(borda, "geoms", [borda]):
            c = np.array(shapely.segmentize(l, 5).coords)
            for a, b in zip(c[:-1], c[1:]):
                m = (a + b) / 2; tris.setdefault(f"{int((m[0] - GX) // CH)}_{int((m[1] - GZ) // CH)}", ([], [], []))[2].append((*a, *b))
    # ---- calçada junto às cercas, em quadros da grade do terreno
    pas = {}; PM = []
    for q in PAS:
        x0, z0, x1, z1 = q.bounds
        for i in range(int((x0 - GX) // C), int((x1 - GX) // C) + 1):
            for j in range(int((z0 - GZ) // C), int((z1 - GZ) // C) + 1):
                for g in getattr(q.intersection(shapely.box(GX + i * C, GZ + j * C, GX + i * C + C, GZ + j * C + C)), "geoms", [q.intersection(shapely.box(GX + i * C, GZ + j * C, GX + i * C + C, GZ + j * C + C))]):
                    if g.geom_type == "Polygon" and g.area > .02: pas.setdefault(f"{int(i * C // CH)}_{int(j * C // CH)}", []).extend(np.round(np.array(t.exterior.coords)[:3], 1) for t in shapely.constrained_delaunay_triangles(g).geoms)
    for t in pas.values(): t = np.array(t); v = np.unique(np.concatenate([t, t.mean(1, keepdims=True), (t + np.roll(t, 1, 1)) / 2], 1).reshape(-1, 2), axis=0); PM.append(np.c_[v, cr(*v.T) - .05])
    if PAS: UP = shapely.union_all(PAS); shapely.prepare(UP)
    for ck in chunks.values():
        for k in ("mv", "mi", "me", "mb"): ck.pop(k, None)
        if PAS and ck.get("t"):                                       # árvore da calçada fica, no nível dela
            t = np.array(ck["t"], float).reshape(-1, 5); k = shapely.contains_xy(UP, t[:, 0], t[:, 2])
            if k.any(): t[k, 1] = np.round(cr(t[k, 0], t[k, 2]) - .1, 1); ck["t"] = t.ravel().tolist()
    # ---- terreno 0,3 m abaixo do piso, sem cobrir via nenhuma
    H0 = H.copy(); nz, nx = H.shape; T = shapely.STRtree([p for p, _ in todos]); J, I = np.meshgrid(np.arange(nz), np.arange(nx), indexing="ij"); G = shapely.points(GX + I.ravel() * C, GZ + J.ravel() * C)
    a, _, = T.query(G, predicate="dwithin", distance=C * 1.45); a = np.unique(a); d = shapely.distance(ALL, G[a]); d = np.where(shapely.contains(shopping.CALCADA.get("predio", shapely.Polygon()), G[a]), 0, d); J, I = np.divmod(a, nx); y = cota(GX + I * C, GZ + J * C) - .3
    H[J, I] = np.where(d <= 0, y, H[J, I])                           # em volta, baixa() desce só o que cobriria o piso
    t = np.concatenate([np.array(t) for t, *_ in tris.values() if t]); piso = np.unique(np.concatenate([t, t.mean(1, keepdims=True), (t + np.roll(t, 1, 1)) / 2], 1).reshape(-1, 2).round(1), axis=0); piso = np.c_[piso, cota(*piso.T) - .05]   # nem o próprio piso
    k = np.unique(np.concatenate([TR.query(p, predicate="dwithin", distance=20) for p, _ in todos])); k = k[fl[k] & 1 == 0]
    h = H.ravel().astype(np.float64); terra.baixa(h, meta, np.concatenate([terra.amostra(R[i][1], w[i]) for i in k] + [piso, *PM])); H[:] = h.reshape(H.shape)
    chao = lambda x, z: (lambda k, w_: (H.ravel()[k] * w_).sum(1))(*terra.malha(None, meta, np.c_[x, z]))
    # ---- grava nos chunks
    for key, t in pas.items():
        if key not in chunks: continue
        t = np.array(t); e = np.sort(np.rint(np.stack([t, np.roll(t, -1, 1)], 2).reshape(-1, 2, 2) * 10).astype(int).view("i8,i8"), axis=1).view(int).reshape(-1, 4); e, n = np.unique(e, axis=0, return_counts=True)
        g = ((e[:, 0] == e[:, 2]) & (np.abs((e[:, 0] / 10 - GX + C / 2) % C - C / 2) < .06)) | ((e[:, 1] == e[:, 3]) & (np.abs((e[:, 1] / 10 - GZ + C / 2) % C - C / 2) < .06))   # divisa de quadro não é borda
        m = lotes.malha((t.reshape(-1, 2), e[(n == 1) & ~g] / 10), cr, chao); chunks[key].update({"m" + k[1]: v for k, v in m.items()})
    meta["muro"] = {}                                                 # cota do pé das cercas: a do piso mais alto dos dois lados (o terreno por baixo desce para não furar a calçada)
    for nome, d in passeio.D.items():
        q = np.concatenate([shapely.get_coordinates(shapely.segmentize(shapely.LineString(np.array(c).reshape(-1, 2)), 3)) for c in d["c"]] + [np.array(d["p"])[:, :2]]); g = shapely.points(q)
        y = np.maximum(chao(*q.T) + .3, np.where(shapely.distance(ALL, g) < 2.5, cota(*q.T), -9)); y = np.maximum(y, np.where(shapely.distance(UP, g) < 1, cr(*q.T), -9)) if PAS else y; meta["muro"][nome] = np.round(np.c_[q, y], 2).ravel().tolist()
    leito = shapely.STRtree(shapely.buffer(LR, w / 2, cap_style="flat"))
    for key, (T3, K, E) in tris.items():
        if key not in chunks: continue
        ck = chunks[key]
        if T3:
            Q = np.rint(np.concatenate(T3) * 100).astype(np.int64); K = np.repeat(K, 3); U, ix = np.unique(np.c_[Q, K], axis=0, return_inverse=True); x, z = U[:, 0] / 100, U[:, 1] / 100
            ck["pv"] = np.c_[x, np.round(cota(x, z) - .02, 2), z].ravel().tolist(); ck["pi"] = ix.ravel().tolist(); ck["pk"] = U[:, 2].tolist() if K.any() else 0
        if E:                                                         # sob uma via não há borda de pátio
            E = np.array(E); fora = np.ones(len(E), bool); fora[leito.query(shapely.points((E[:, :2] + E[:, 2:]) / 2), predicate="within")[0]] = False; E = E[fora]; a, b = E[:, :2], E[:, 2:]; ya, yb = cota(*a.T) - .02, cota(*b.T) - .02
            ck["pe"] = np.round(np.c_[a[:, 0], ya, a[:, 1], np.minimum(ya - .3, chao(*a.T) - .2), b[:, 0], yb, b[:, 1], np.minimum(yb - .3, chao(*b.T) - .2)], 2).ravel().tolist()
    q = np.concatenate(V)
    if len(q):
        y = cota(q[:, :, 0].ravel(), q[:, :, 1].ravel()).reshape(-1, 4); o = np.round(np.dstack([q[:, :, 0], y - .005, q[:, :, 1]]), 2); m = q.mean(1)
        for v, i, j in zip(o, (m[:, 0] - GX) // CH, (m[:, 1] - GZ) // CH):
            if f"{int(i)}_{int(j)}" in chunks: chunks[f"{int(i)}_{int(j)}"].setdefault("vg", []).extend(v.ravel().tolist())
    for ck in chunks.values():                                      # pé da borda da calçada acompanha o terreno que desceu
        if ck.get("swb"): v = np.array(ck["swv"], float).reshape(-1, 3); b = np.array(ck["swb"], float); n = chao(v[:, 0], v[:, 2]) - .2; m = n < b - .02; b[m] = np.round(n[m], 2); ck["swb"] = b.tolist()
    n_il = ilhas(chunks, ALL.union(shopping.CALCADA.get("predio", shapely.Polygon())))
    for ck in chunks.values():
        if any(f[0] == 22 for f in ck.get("il", [])): ck["il"] = [f for f in ck["il"] if f[0] != 22]
    a, b = np.array([-2978.7, 521.8]), np.array([-2960.8, 505.9]); u = (b - a) / np.hypot(*(b - a)); n = np.array([-u[1], u[0]]) * 1.5   # faixa de pedestres da caixa d'água até a calçada do Colinas (satélite)
    for s in np.arange(0, np.hypot(*(b - a)), .95):
        p = a + u * s; q = np.array([p - n, p + n, p + n + u * .5, p - n + u * .5]); k = f"{int((p[0] - GX) // CH)}_{int((p[1] - GZ) // CH)}"; t = q[[0, 1, 2, 0, 2, 3]]
        if k in chunks: chunks[k].setdefault("il", []).append([22, np.round(np.c_[t[:, 0], cota(*t.T) + .04, t[:, 1]], 2).ravel().tolist(), None])
    for g in shopping.JARDIM:                                       # canteiros do Colinas: grama por cima do piso, em chapas de 4 m para acompanhar o chão
        x0, z0, x1, z1 = g.bounds
        for x in np.arange(x0, x1, 4):
            for z in np.arange(z0, z1, 4):
                t = [np.array(r.exterior.coords)[:3] for q in partes(g.intersection(shapely.box(x, z, x + 4, z + 4))) for r in shapely.constrained_delaunay_triangles(q).geoms]; k = f"{int((x - GX) // CH)}_{int((z - GZ) // CH)}"
                if t and k in chunks: t = np.concatenate(t); chunks[k].setdefault("il", []).append([24, np.round(np.c_[t[:, 0], cota(*t.T) + .14, t[:, 1]], 2).ravel().tolist(), None])
    return {"calçadas junto às cercas m²": round(sum(q.area for q in PAS)), "ilhas no pátio": n_il, "pátios": len(todos), "hectares": round(sum(p.area for p, _ in todos) / 1e4, 1), "vagas": nv, "coberturas": len(COB), "canteiros": len(PT), "árvores fora do corredor": nt, "nós do terreno": int((np.abs(H - H0) > .05).sum())}


if __name__ == "__main__":                                       # teste: pátio de 40 x 20 m com um corredor no meio
    F = shapely.box(0, 0, 40, 20); l = shapely.LineString([(0, 10), (40, 10)]); a, b = fila(l, MEIO, F, []), fila(l, -MEIO, F, [])
    assert len(a) == len(b) == 16 and not shapely.union_all(shapely.polygons(a)).intersects(shapely.union_all(shapely.polygons(b)))
    assert not len(fila(l, MEIO, F, [F])) and len(virtuais(F)) == 1 and abs(virtuais(F)[0].length - 40) < .01
    c = Cota([(np.array([[0, 10., 0], [40, 12., 0]]), 2, 0)], [(np.array([[0, 30., 20], [40, 30., 20]]), 4, 1)]); assert abs(c(20, 1)[0] - 11) < .01 and abs(c(20, 9)[0] - 11) < .01   # rua 19 m acima não puxa o pátio
    k = {"a": {"il": [[24, [1, 0, 1, 5, 0, 1, 1, 0, 5], None], [24, [50, 0, 50, 55, 0, 50, 50, 0, 55], None]]}}; assert ilhas(k, F) == 1 and k["a"]["il"][0][1][0] == 50
    print("ok", FLAG)
