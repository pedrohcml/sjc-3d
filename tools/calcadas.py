"""Geometria das calçadas de um chunk (roda em processos paralelos chamados por build.py)."""
import numpy as np, shapely


def chunk(args):
    """(chave, x0, z0, CH, [(linha xz, largura externa)], [(linha xz, meia largura)]) -> (chave, triângulos, contorno)"""
    key, x0, z0, CH, outer, inner, pisos = args
    # lado: 0 os dois; 1 só esquerda do registro (normal (tz,-tx) = lado negativo do buffer de um lado); -1 só direita
    # ponta que segue numa via sem calçada (alça, rodovia): corta reto, sem dar a volta nela
    bf = lambda c, r, sd, ct=(0, 0): shapely.union_all([shapely.LineString(c).buffer(r, cap_style="flat")] + [shapely.Point(p).buffer(r, quad_segs=4) for p, t in zip((c[0], c[-1]), ct) if not t]) if sd == 0 else shapely.LineString(c).buffer(-r * sd, single_sided=True)
    out = [bf(c, r, sd, *ct) for c, r, sd, hi, *ct in outer if not hi]
    up = [bf(c, r, sd, *ct) for c, r, sd, hi, *ct in outer if hi]                 # via em aterro/erguida: o fechamento do gore (2D) não vale p/ pista lá embaixo
    inn = [shapely.LineString(c).buffer(r, cap_style="flat") for c, r, *t in inner if not any(t)]
    pt_ = {}                                                              # emenda de duas ruas em curva: disco na junta, senão sobra uma cunha de calçada na pista
    for c, r, *t in inner:
        if any(t): continue
        for e, v in ((c[0], c[1]), (c[-1], c[-2])):
            d = np.subtract(v, e); pt_.setdefault((round(float(e[0]), 1), round(float(e[1]), 1)), []).append((r, d / (np.hypot(*d) or 1)))
    for e, L in pt_.items():
        q = [min(a[0], b[0]) for i, a in enumerate(L) for b in L[:i] if a[1] @ b[1] < (0.3 if len(L) == 2 else -0.5)]   # mesmo limite da emenda desenhada no jogo
        if q: inn.append(shapely.Point(e).buffer(max(q), quad_segs=6))
    iu = shapely.union_all(inn) if inn else shapely.Polygon()
    rail = shapely.union_all([shapely.LineString(c).buffer(r, cap_style="flat") for c, r, *t in inner if any(t)])   # fora do fechamento do gore
    # gore/cunha entre pistas (vão < 8 m): no real é zebrado ou grama, não calçada -> fechamento morfológico das pistas
    gap = shapely.difference(iu.buffer(4.0, quad_segs=4).buffer(-4.0, quad_segs=4), iu) if inn else shapely.Polygon()
    gap = shapely.union_all([g for g in getattr(gap, "geoms", [gap]) if g.area > 8])   # esquina comum (filete < 4 m²) fica
    poly = shapely.union(shapely.difference(shapely.union_all(out), shapely.union(iu, gap)), shapely.difference(shapely.union_all(up), iu)).difference(rail)
    poly = shapely.make_valid(shapely.make_valid(poly).intersection(shapely.box(x0, z0, x0 + CH, z0 + CH)).simplify(0.15)).segmentize(4.0)
    poly = poly.buffer(-0.45, join_style="mitre").buffer(0.45, join_style="mitre")          # sem lasca pontuda entrando na pista
    poly = shapely.union_all([g for g in getattr(poly, "geoms", [poly]) if g.area > 25 or g.distance(shapely.box(x0, z0, x0 + CH, z0 + CH).exterior) < 0.1]).segmentize(4.0)   # nem ilhota solta
    lt = None
    if pisos:                                                             # piso dos lotes: do fundo da calçada (0,3 m por baixo dela) até a fachada
        p_ = shapely.union_all(pisos).intersection(shapely.box(x0, z0, x0 + CH, z0 + CH)).difference(shapely.union_all([iu, rail, poly.buffer(-0.3)]))
        p_ = p_.buffer(-0.2, join_style="mitre").buffer(0.2, join_style="mitre").segmentize(4.0)
        t_, e_ = tri_(p_, x0, z0, CH)
        lt = (np.concatenate(t_), np.concatenate(e_)) if t_ else None
    tri, E = tri_(poly, x0, z0, CH)
    if not tri:
        return key, None, None, lt
    return key, np.concatenate(tri), (np.concatenate(E) if E else np.zeros((0, 4))), lt


def tri_(poly, x0, z0, CH):
    tri, E = [], []
    for pg in getattr(poly, "geoms", [poly]):
        if pg.geom_type != "Polygon" or pg.area < 1:
            continue
        try:
            tg = shapely.constrained_delaunay_triangles(pg)
        except shapely.errors.GEOSException:                   # polígono degenerado (sobra do recorte do gore)
            try:
                tg = shapely.constrained_delaunay_triangles(pg.buffer(0.01).buffer(-0.01))
            except shapely.errors.GEOSException:
                continue
        for t in getattr(tg, "geoms", []):
            if t.geom_type == "Polygon":
                tri.append(np.array(t.exterior.coords)[:3])
        for ring in [pg.exterior, *pg.interiors]:
            c = np.array(ring.coords)
            a_, b_ = c[:-1], c[1:]
            on = lambda v, lo: np.abs(v - lo) < 0.05
            seam = (on(a_[:, 0], x0) & on(b_[:, 0], x0)) | (on(a_[:, 0], x0 + CH) & on(b_[:, 0], x0 + CH)) | \
                   (on(a_[:, 1], z0) & on(b_[:, 1], z0)) | (on(a_[:, 1], z0 + CH) & on(b_[:, 1], z0 + CH))
            E.append(np.column_stack([a_, b_])[~seam])
    return tri, E

def soltas(cks, chao):
    """tira trilhas (classe 9-14) com menos de 20 m, sem ligação nas duas pontas e mais de 0,8 m acima do chão"""
    cks = list(cks); n = 0
    pe = shapely.STRtree([shapely.Point(r[4][k], r[4][k + 2]) for c in cks for r in c.get("r", []) for k in (0, -3)])
    def solta(r):
        if r[2] & 1 or not 9 <= r[0] <= 14: return False
        a = np.array(r[4], float).reshape(-1, 3)
        return (np.hypot(*np.diff(a[:, [0, 2]], axis=0).T).sum() < 20 and (a[:, 1] - chao(a[:, 0], a[:, 2])).max() > 0.8
                and all(len(pe.query(shapely.Point(a[k, 0], a[k, 2]), predicate="dwithin", distance=1.5)) < 2 for k in (0, -1)))
    for c in cks:
        if "r" in c: v = [r for r in c["r"] if not solta(r)]; n += len(c["r"]) - len(v); c["r"] = v
    return n
