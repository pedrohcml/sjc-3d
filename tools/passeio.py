"""Calçada entre a guia da rua e a cerca dos shoppings: o mapa-base não tem calçada nas vias principais e sobrava grama até a mureta (Street View: piso até a cerca)."""
import json, pathlib, re, numpy as np, shapely
D = {k: json.loads(v) for k, v in re.findall(r'"(CV|VS|COL|JO)":(\{.*?\]\]\})', (pathlib.Path(__file__).parents[1] / "web/js/shoppings_dados.js").read_text(encoding="utf-8"), re.S)}
CERCAS = [shapely.LineString(np.array(c).reshape(-1, 2)) for d in D.values() for c in d["c"]]
VAOS = [shapely.LineString([(x - uz * (w + 1), z + ux * (w + 1)), (x + uz * (w + 1), z - ux * (w + 1))]) for d in D.values() for x, z, ux, uz, w in d["p"]]   # portões: fecham o contorno
partes = lambda g: [p for p in getattr(g, "geoms", [g]) if p.geom_type == "Polygon" and p.area > .5]
CHEIA, FAIXA = 7.5, 3.0                                       # vão até 7,5 m é calçada inteira; acima disso, 3 m junto à guia


def faixas(LR, w, rua, via, ocup):
    """LR: eixos; w: larguras; rua/via: máscaras das ruas com guia e de todas as pistas; ocup: calçadas que já existem"""
    T = shapely.STRtree(LR[rua]); wr = w[rua]; out = []; pista = shapely.STRtree(shapely.buffer(LR[via], w[via] / 2, cap_style="flat")); muro = shapely.union_all(CERCAS + VAOS)
    for c in CERCAS:
        if c.length < 1.5: continue
        ds = np.linspace(0, c.length, max(2, int(c.length) + 1)); p = shapely.line_interpolate_point(c, ds); viz = T.query(c, predicate="dwithin", distance=24)
        if not len(viz): continue
        d = np.min([shapely.distance(LR[rua][i], p) - wr[i] / 2 for i in viz], 0); g = []
        for k, lim in ((d < CHEIA, CHEIA), ((d >= CHEIA) & (d < 14), 14)):
            for r in np.split(np.arange(len(ds)), np.nonzero(np.diff(k.astype(int)))[0] + 1):
                if not k[r[0]] or len(r) < 3: continue
                perto = shapely.ops.substring(c, ds[max(r[0] - 1, 0)], ds[min(r[-1] + 1, len(ds) - 1)]).buffer(lim + .3, cap_style="flat")
                g.append(perto.intersection(shapely.union_all([LR[rua][i].buffer(wr[i] / 2 + (lim + .3 if lim == CHEIA else FAIXA), cap_style="flat") for i in viz])))
        if not g: continue
        g = shapely.union_all(g); g = g.difference(shapely.union_all([muro.buffer(.12, cap_style="flat"), *pista.geometries[pista.query(g, predicate="intersects")], *(ocup.geometries[ocup.query(g, predicate="intersects")] if ocup else [])]))
        R = shapely.union_all([LR[rua][i].buffer(wr[i] / 2, cap_style="flat") for i in viz])
        out += [q for q in partes(shapely.make_valid(g)) if q.area > 3 and q.distance(R) < .15]    # o lado de dentro da cerca não encosta na guia
    return partes(shapely.make_valid(shapely.union_all(out)).buffer(-.2, join_style="mitre").buffer(.2, join_style="mitre")) if out else []


import shapely.ops
if __name__ == "__main__":
    a, b = CERCAS[:], VAOS[:]; CERCAS[:] = [shapely.LineString([(0, 0), (50, 0)])]; VAOS[:] = []
    L = np.array([shapely.LineString([(-10, 9), (60, 9)])]); m = np.array([True]); f = faixas(L, np.array([8.]), m, m, None)
    assert len(f) == 1 and 235 < f[0].area < 260 and f[0].bounds[1] > 0, [q.bounds for q in f]                         # 50 x 5 m, só do lado da rua
    f = faixas(L, np.array([8.]), m, m, shapely.STRtree([shapely.box(-10, 0, 60, 9)])); assert not f              # já tem calçada
    CERCAS[:], VAOS[:] = a, b; print("ok", len(CERCAS), "cercas", round(sum(c.length for c in a)), "m")
