"""Lotes comerciais no nível da via (tools/lotes.json, conferido no Street View): piso da calçada até a fachada, pátio de posto,
terreno e prédios da frente na cota da calçada, muros entre vizinhos.  Usado por build.py; teste: python tools/lotes.py"""
import json, pathlib, numpy as np, shapely
from common import to_xz
_J = json.loads((pathlib.Path(__file__).parent / "lotes.json").read_text(encoding="utf-8"))
_xz = lambda r: np.array([to_xz(lo, la) for la, lo in r], float)
_N = json.loads((pathlib.Path(__file__).parent / "junta.json").read_text(encoding="utf-8"))   # vazios que não existem na vida real
PISOS = [shapely.make_valid(shapely.Polygon(_xz(p[0]), [_xz(h) for h in p[1:]])) for p in _J["pisos"] + _N["pisos"]]
AREA = shapely.union_all(PISOS); PISOS = [g for g in getattr(AREA, "geoms", [AREA]) if g.geom_type == "Polygon"]; shapely.prepare(AREA)   # pátios que se tocam viram um piso só
MUROS = [dict(m, xz=_xz(m["linha"])) for m in _J["muros"] + _N["muros"]]


class Cota:
    """topo do piso: calçada (pista + 15 cm) da rua vizinha; entre ruas de cotas diferentes, média pesada pela proximidade (sem degrau)"""
    def __init__(self, RS):                                     # RS: x, z, y da pista - 0,3, meia largura, id da rua
        self.RS = RS[shapely.distance(AREA.envelope, shapely.points(RS[:, 0], RS[:, 1])) < 70]
        self.T = shapely.STRtree(shapely.points(self.RS[:, 0], self.RS[:, 1]))

    def __call__(self, x, z):
        x, z = np.atleast_1d(np.asarray(x, float)), np.atleast_1d(np.asarray(z, float)); P = shapely.points(x, z); RS = self.RS
        y = RS[self.T.nearest(P), 2].copy()
        a, b = self.T.query(P, predicate="dwithin", distance=45.0)
        d = np.maximum(np.hypot(RS[b, 0] - x[a], RS[b, 1] - z[a]) - RS[b, 3], 0)
        o = np.lexsort((d, RS[b, 4], a)); a, b, d = a[o], b[o], d[o]
        f = np.r_[True, (a[1:] != a[:-1]) | (RS[b[1:], 4] != RS[b[:-1], 4])] if len(a) else np.zeros(0, bool)   # ponto mais próximo de cada rua
        a, b, w = a[f], b[f], 1 / (d[f] + 0.2) ** 2
        s = np.bincount(a, w, len(x)); v = np.bincount(a, w * RS[b, 2], len(x)); m = s > 0
        y[m] = v[m] / s[m]
        return y + 0.45


def nivela(H, X, Z, ground, RS, chunks, BLD, PADS):
    """terreno 0,3 m abaixo do piso (a colisão do jogo soma 0,3), prédios da frente assentados no piso; os de trás acompanham o chão"""
    cota = Cota(RS); H0 = H.copy(); x0, z0, x1, z1 = AREA.bounds; C = float(X[0, 1] - X[0, 0])
    J, I = np.nonzero((X > x0 - 20) & (X < x1 + 20) & (Z > z0 - 20) & (Z < z1 + 20))
    d = shapely.distance(AREA, shapely.points(X[J, I], Z[J, I])); k = d < C * 1.45; J, I, d = J[k], I[k], d[k]   # todo nó de célula que toca o piso
    y = cota(X[J, I], Z[J, I]) - 0.3
    H[J, I] = np.where(d <= 0, y, np.minimum(H[J, I], y - 0.05))
    H[J, I] = np.where((d > 0) & (H[J, I] < y - 1.5), y - 1.5, H[J, I])                  # sem buraco colado no pátio
    dH = H - H0; rec = {tuple(b[5][:4]): b for ck in chunks.values() for b in ck["b"] if b[0] < 8}; n = na = 0; mx = 0.0
    T = shapely.STRtree([p[0] for p in PADS]); fr = set(T.query(AREA, predicate="intersects").tolist())
    fr = {i for i in fr if PADS[i][0].intersection(AREA).area > 0.5}
    j0, i0 = (Z[0, 0], X[0, 0])
    for i, (poly, base, r0, *_) in enumerate(PADS):
        c = poly.centroid
        if not (x0 - 20 < c.x < x1 + 20 and z0 - 20 < c.y < z1 + 20): continue
        if i in fr:
            q = poly.intersection(AREA).centroid; nb = float(cota(q.x, q.y)[0]) - 0.05; n += 1; mx = max(mx, abs(nb - BLD[i][1]))
        else:
            dy = float(dH[int(round((c.y - j0) / C)), int(round((c.x - i0) / C))])
            if abs(dy) < 0.1: continue
            nb = BLD[i][1] + dy; na += 1
        r = rec.get(tuple(r0[5][:4]))
        if r: r[1] = round(nb, 1)
        BLD[i] = (BLD[i][0], nb) + tuple(BLD[i][2:])
    return {"prédios no nível da via": n, "maior acerto (m)": round(mx, 1), "de trás": na}


KIND = {"casa": 0, "apto": 1, "comercio": 2, "industria": 3, "edicula": 4, "institucional": 5}; TERREO = {"loja": 1, "vidro": 2, "garagem": 3, "pilotis": 4}   # iguais aos do build


def junta(chunks, BLD):
    """prédios encostados no vizinho e prédios que faltam no mapa-base (tools/junta.json); pode rodar de novo sobre o mapa pronto"""
    R = [(b, ck) for ck in chunks.values() for b in ck["b"] if b[0] < 8]; PR = [shapely.Polygon(np.array(b[5]).reshape(-1, 2)) for b, _ in R]
    TR, TB = shapely.STRtree(PR), shapely.STRtree([b[0] for b in BLD]); n = nv = 0; sem = []
    for e in _N["predios"]:
        P = shapely.Polygon(_xz(e["poly"])); em = shapely.Point(_xz([e["em"]])[0]); ov = e.get("ov"); novo = e.get("novo")
        acha = lambda T, G: min(T.query(em.buffer(.3), predicate="intersects").tolist(), key=lambda k: abs(G(k).area - P.area), default=None)
        i, k = acha(TB, lambda k: BLD[k][0]), acha(TR, lambda k: PR[k])
        if k is None: sem.append(e["em"]); continue
        p = np.array(P.exterior.coords)[:-1]; p = np.round(p[::-1] if P.exterior.is_ccw else p, 1); r, ck = R[k]
        if novo:
            if len(TR.query(P.representative_point(), predicate="intersects")): continue   # já está no mapa
            r = [2, r[1], 4, 0, 50, None, 0]; ck["b"].append(r); i = None; nv += 1
        else: r[3] = 0; n += 1
        r[5] = p.ravel().tolist()
        if ov:
            r[0] = KIND[ov["kind"]]; r[2] = ov["floors"] * 3 + 1; r[4] = r[4] % 100 + 100 * TERREO.get(ov.get("terreo"), 0); r[6:7] = [int(ov["color"], 16)]
        v = (shapely.Polygon(p), r[1], r[2], BLD[i][3] if i is not None else None, ov or (BLD[i][4] if i is not None else None))
        if i is None: BLD.append(v)
        else: BLD[i] = v
    n_ref = refaz(chunks, BLD)
    if sem: print("junta: sem prédio em", sem)
    return {"encostados": n, "novos": nv, "refeitos": n_ref}


def refaz(chunks, BLD):
    """fileiras refeitas pelo Street View (junta.json "refeitos", contorno em metros do mapa): sai o que o mapa-base tem no lugar, entra o que existe; pode rodar de novo"""
    if not _N.get("refeitos"): return 0
    G = [shapely.Polygon(e["xz"]) for e in _N["refeitos"]]; assert all(g.is_valid for g in G)
    sai = lambda g: any(g.contains(shapely.Point(p)) for p in _N["apaga"]) or any(g.intersection(q).area > 0.5 * min(g.area, q.area) for q in G)
    B = [(shapely.make_valid(shapely.Polygon(np.array(b[5]).reshape(-1, 2))), b, ck) for ck in chunks.values() for b in ck["b"] if b[0] < 8 and np.hypot(b[5][0] - G[0].centroid.x, b[5][1] - G[0].centroid.y) < 400]
    velho = [v for v in B if sai(v[0])]; ids = {id(v[1]) for v in velho}
    for ck in chunks.values(): ck["b"] = [b for b in ck["b"] if id(b) not in ids]
    BLD[:] = [b for b in BLD if not sai(b[0])]
    for e, g in zip(_N["refeitos"], G):
        base, ck = min(((g.centroid.distance(v[0].centroid), k) for k, v in enumerate(velho)))[1], None; base, ck = velho[base][1][1], velho[base][2]
        p = np.array(g.exterior.coords)[:-1]; p = p[::-1] if g.exterior.is_ccw else p
        ck["b"].append([KIND[e["tipo"]], base, e["alt"], 0, 50 + 100 * TERREO.get(e.get("terreo"), 0), np.round(p, 2).ravel().tolist(), int(e["cor"], 16)])
        BLD.append((g, base, e["alt"], None, {"letreiros": [], "refeito": e}))
    return len(G)


def malha(tri_ed, cota, ground):
    """triângulos e contorno (x,z) -> vértices com cota, índices, arestas e base da borda"""
    T, E = tri_ed; Q = np.rint(T * 10).astype(np.int64); U, I = np.unique(Q, axis=0, return_inverse=True); V = U / 10.0; I = I.ravel()
    y = cota(V[:, 0], V[:, 1]) - 0.01; ix = {tuple(u): k for k, u in enumerate(U.tolist())}
    e = [(ix.get(tuple(a[:2])), ix.get(tuple(a[2:]))) for a in np.rint(E * 10).astype(int).tolist()]
    return dict(lv=np.column_stack([V[:, 0], np.round(y, 2), V[:, 1]]).ravel().tolist(), li=I.astype(int).tolist(),
                le=[k for a in e if None not in a and a[0] != a[1] for k in a], lb=np.round(np.minimum(y - 0.3, ground(V[:, 0], V[:, 1]) - 0.2), 2).tolist())


if __name__ == "__main__":
    b = AREA.bounds; cx = (b[0] + b[2]) / 2; t = np.arange(b[1], b[3], 2.0)   # duas ruas paralelas em cotas 10 e 12
    RS = np.concatenate([np.c_[np.full(len(t), cx + dx), t, np.full(len(t), y), np.full(len(t), 3.0), np.full(len(t), i)] for i, (dx, y) in enumerate(((0, 10), (30, 12)))])
    c = Cota(RS); m = float(b[1] + b[3]) / 2
    assert abs(c(cx + 3, m)[0] - 10.45) < .05 and abs(c(cx + 27, m)[0] - 12.45) < .05 and 11.3 < c(cx + 15, m)[0] < 11.6
    print("ok", len(PISOS), "pisos", len(MUROS), "muros")
