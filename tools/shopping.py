"""Shoppings: acerta altura/cor/parede dos prédios (Street View e satélite) e abre espaço para a garagem do CenterVale (web/js/shoppings.js)."""
import re, numpy as np, shapely
from pathlib import Path
_js = (Path(__file__).parents[1] / "web/js/shoppings.js").read_text(encoding="utf-8")
_g = {k: float(v) for k, v in re.findall(r"\b(ox|oz|ux|uz|vx|vz|L|W): (-?[\d.]+)", _js[_js.index("const G ="):][:400])}
_p = lambda u, v: (_g["ox"] + u * _g["ux"] + v * _g["vx"], _g["oz"] + u * _g["uz"] + v * _g["vz"])
GAR = shapely.Polygon([_p(0, 0), _p(_g["L"], 0), _p(_g["L"], _g["W"]), _p(0, _g["W"])])
# ponto dentro do prédio, área mínima, tipo, altura, seed (5xx parede cega, 6xx torre de faixas, 2xx vidro), cor
SHOP = [("CenterVale", (-150, 20), 3e4, 2, 11.5, 501, 0xe4d9c6), ("Vale Sul", (-1300, 1840), 3e4, 2, 12, 502, 0xf7f1e2), ("Colinas", (-2960, 420), 1e4, 2, 13, 503, 0xf1ece0),
        ("torre Colinas", (-2872, 571), 800, 2, 76, 600, 0xf2f2f0), ("Jardim Oriente", (-1700, 4060), 3e4, 2, 11, 504, 0xf1ece0),
        ("Shopping Centro", (-590, -1720), 2e3, 2, 13, 505, 0xe0d2b8), ("Faro", (-530, -2030), 2e3, 2, 10, 506, 0xeeeeec), ("Aquarius Open Mall", (-2180, 1581), 800, 2, 6, 200, 0x9a8c82),
        ("Esplanada", (-1900, -335), 800, 2, 6.2, 508, 0xe9e1d2), ("Madrid Open Mall", (-6200, 455), 1000, 2, 8, 200, 0x4a4e55)]
_poly = lambda r: shapely.make_valid(shapely.Polygon(np.array(r).reshape(-1, 2)))

def antes(chunks, BLD, chave):
    """antes de estac: a garagem ocupa o lugar dela (nada de vaga, canteiro ou árvore embaixo); letreiros soltos não grudam nos shoppings."""
    sai = lambda q: q.intersection(GAR).area > 0.5 * q.area
    for c in chunks.values(): c["b"] = [b for b in c["b"] if not sai(_poly(b[5]))]
    c = GAR.centroid; chunks[chave(c.x, c.y)]["b"].append([2, 596.4, 14.9, 0, 500, np.round(np.array(GAR.exterior.coords)[:4], 2).ravel().tolist(), 0xf1eee7])
    P = [shapely.Point(s[1]) for s in SHOP]
    BLD[:] = [b for b in BLD if not (sai(shapely.make_valid(b[0])) or any(b[0].area > s[2] and b[0].contains(p) for s, p in zip(SHOP, P)))]

def limpa(c):
    """corredores que o mapa trazia como pontes dentro da garagem, e o que nasceu deles"""
    dentro = lambda a, k=0: shapely.intersects_xy(GAR, a[:, 0], a[:, 2 - k])
    R = []
    for r in c.get("r", []):
        a = np.array(r[4], float).reshape(-1, 3); m = dentro(a)
        if m.mean() > 0.5: continue
        if m[-1] and not (len(r) > 5 and r[5]): r[4] = a[:len(a) - int(np.argmin(m[::-1]))].ravel().tolist()        # rua que termina na parede
        R.append(r)
    if len(R) != len(c.get("r", [])): c["r"] = R
    if c.get("bc"): c["bc"] = [b for b in c["bc"] if not GAR.buffer(2).contains(shapely.Point(b[:2]))]
    if c.get("swv") and c.get("swi"):
        m = dentro(np.array(c["swv"], float).reshape(-1, 3)); i = np.array(c["swi"]).reshape(-1, 3); k = ~m[i].any(1)
        if not k.all(): c["swi"] = i[k].ravel().tolist()

def aplica(chunks):
    n = {}
    for c in chunks.values():
        limpa(c)
        c["b"] = [b for b in c["b"] if not (b[0] == 2 and b[4] == 500)]
        for b in c["b"]:
            if b[0] >= 8: continue
            q = _poly(b[5])
            for nome, p, a, kind, h, seed, cor in SHOP:
                if q.area > a and q.contains(shapely.Point(p)):
                    b[0], b[2], b[3], b[4] = kind, h, 0, seed; b[6:7] = [cor]; n[nome] = round(q.area)
    falta = [s[0] for s in SHOP if s[0] not in n]
    return n, "não achados", falta

if __name__ == "__main__":
    k = {"a": {"b": [[1, 0, 9, 0, 3, [-160, -130, -90, -70, -60, -110, -125, -170]], [1, 0, 9, 0, 3, [-400, -200, 100, -200, 100, 300, -400, 300]]]}}
    antes(k, [], lambda x, z: "a"); assert len(k["a"]["b"]) == 2 and k["a"]["b"][-1][4] == 500
    r = aplica(k); assert len(k["a"]["b"]) == 1 and k["a"]["b"][0][4] == 501 and k["a"]["b"][0][6] == 0xe4d9c6, k; print("ok", round(GAR.area))
