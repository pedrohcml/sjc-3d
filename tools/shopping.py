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
        ("Esplanada", (-1900, -335), 800, 2, 6.2, 508, 0xe9e1d2), ("Madrid Open Mall", (-6200, 455), 1000, 2, 8, 200, 0x4a4e55),
        # construções dentro dos terrenos
        ("Atacadão", (-1235, 1710), 5e3, 2, 11, 510, 0x9aa0a8), ("Brescia", (-1510, 1735), 300, 2, 6, 100, 0x7a2c2c), ("Coworking Vale Sul", (-1465, 1800), 500, 2, 7, 200, 0xe9e2d2),
        ("Capital Veículos", (-1100, 2100), 900, 2, 5, 100, 0xf4f3ef), ("Tok&Stok", (-270, -150), 900, 2, 8, 511, 0xf4f2ec), ("Rede Vanguarda", (-325, -100), 900, 2, 8, 200, 0xe6e4de),
        ("casa de máquinas CenterVale", (-197, 88), 200, 2, 6, 512, 0xd9d0c0), ("caixa d'água CenterVale", (-182, 109), 150, 2, 9, 512, 0xcfcabd),
        ("Golden Tulip", (-3018, 408), 500, 2, 28, 0, 0xe8dcc4), ("bloco redondo Colinas", (-2952, 530), 100, 2, 14, 513, 0xc9c8c4), ("Coco Bambu", (-2812, 682), 700, 2, 9, 514, 0xa9a69e), ("Vasto", (-2833, 655), 200, 2, 6, 200, 0x4a4a4c),
        ("Colégio ELO", (-1840, 4170), 5e3, 2, 10, 515, 0xf1ece0), ("anexo Jardim Oriente", (-1798, 4080), 800, 2, 8, 516, 0xf1ece0), ("Redfit", (-1660, 4280), 1500, 2, 8, 517, 0xc62a2c)]
# terrenos (contorno do quarteirão menos os vizinhos): casa e edícula aqui dentro são cobertura de vaga, guarita ou quiosque que o mapa-base confundiu; quem desenha é shoppings.js
SITIO = {"CenterVale": [(-380, -74), (-305, -149), (-255, -195), (-110, -186), (-95, -170), (61, -20), (30, 12), (-126, 178), (-357, -51)],
         "Vale Sul": [(-1550, 1758), (-1557, 1790), (-1547, 1819), (-1170, 2188), (-1155, 2150), (-1138, 2140), (-1066, 2064), (-1038, 2048), (-1026, 2016), (-980, 1974), (-928, 1950), (-904, 1921), (-896, 1905), (-1290, 1518), (-1314, 1519)],
         "Colinas": [(-3197, 266), (-2804, 720), (-2729, 602), (-2729, 588), (-3100, 203)],
         "Jardim Oriente": [(-1822, 3805), (-1822, 3880), (-1816, 4012), (-1912, 4128), (-1912, 4236), (-1862, 4240), (-1852, 4324), (-1834, 4342), (-1572, 4307), (-1572, 4092), (-1552, 4085), (-1552, 3761)]}
SITIO = {k: shapely.Polygon(v) for k, v in SITIO.items()}
def galpao(b, p): return b[0] in (0, 1) and SITIO["Jardim Oriente"].contains(p) and p.x > -1645 and p.y > 4095   # galpões de telha da antiga fábrica
_poly = lambda r: shapely.make_valid(shapely.Polygon(np.array(r).reshape(-1, 2)))

CALCADA = {}   # calçada do Vale Sul: do pátio até a parede, no nível do pátio (tools/estac.py); a árvore que o mapa-base pôs ali e a ponta das trilhas saem
VAO = shapely.Polygon([(-1295, 1900), (-1262, 1920), (-1262, 1978), (-1280, 1978), (-1294, 1970), (-1293, 1915)])   # recorte da entrada curva
def calcada(chunks):
    P = next((q for c in chunks.values() for b in c["b"] if b[0] < 8 for q in [_poly(b[5])] if q.area > SHOP[1][2] and q.contains(shapely.Point(SHOP[1][1]))), None)
    if P is None: return
    A = P.buffer(16, join_style="mitre").union(VAO).difference(P).intersection(SITIO["Vale Sul"]); CALCADA.update(predio=P, area=A); fora = lambda a: ~shapely.intersects_xy(A.union(P), a[:, 0], a[:, 2])
    for c in chunks.values():
        if c.get("t"): t = np.array(c["t"], float).reshape(-1, 5); c["t"] = t[fora(t)].ravel().tolist()
        R = []
        for r in c.get("r", []):
            if r[0] >= 9:                                       # trilha: fica o maior trecho de fora
                a = np.array(r[4], float).reshape(-1, 3); m = fora(a)
                if not m.all():
                    g = max(np.split(np.arange(len(a)), np.nonzero(np.diff(m.astype(int)))[0] + 1), key=lambda i: m[i].sum())
                    if m[g].sum() < 2: continue
                    r[4] = a[g].ravel().tolist(); del r[6:]
            R.append(r)
        if "r" in c: c["r"] = R

def antes(chunks, BLD, chave):
    """antes de estac: a garagem ocupa o lugar dela (nada de vaga, canteiro ou árvore embaixo); letreiros soltos não grudam nos shoppings."""
    sai = lambda q: q.intersection(GAR).area > 0.5 * q.area
    for c in chunks.values(): c["b"] = [b for b in c["b"] if not sai(_poly(b[5]))]
    P = [shapely.Point(s[1]) for s in SHOP]; nome = lambda g: any(g.area > s[2] and g.contains(p) for s, p in zip(SHOP, P)); sitio = shapely.union_all(list(SITIO.values()))
    def falsa(b): g = _poly(b[5]); p = g.centroid; return b[0] in (0, 4) and sitio.contains(p) and not galpao(b, p) and not nome(g)
    for c in chunks.values(): c["b"] = [b for b in c["b"] if not falsa(b)]
    calcada(chunks); c = GAR.centroid; chunks[chave(c.x, c.y)]["b"].append([2, 596.4, 14.9, 0, 500, np.round(np.array(GAR.exterior.coords)[:4], 2).ravel().tolist(), 0xf1eee7])
    BLD[:] = [b for b in BLD if not (sai(shapely.make_valid(b[0])) or nome(b[0]) or b[0].area < 600 and sitio.contains(b[0].centroid))]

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
    n = {}; sitio = shapely.union_all(list(SITIO.values()))
    for c in chunks.values():
        limpa(c)
        c["b"] = [b for b in c["b"] if not (b[0] == 2 and b[4] == 500 or b[0] == 10 and sitio.contains(_poly(b[5]).centroid))]
        for b in c["b"]:
            if b[0] >= 8: continue
            q = _poly(b[5])
            if galpao(b, q.centroid): b[0], b[2], b[3], b[4] = 3, 4.5, int(len(b[5]) == 8), 1; b[6:7] = [0xf2efe6]; continue
            for nome, p, a, kind, h, seed, cor in SHOP:
                if q.area > a and q.contains(shapely.Point(p)):
                    b[0], b[2], b[3], b[4] = kind, h, 0, seed; b[6:7] = [cor]; n[nome] = round(q.area); break
    falta = [s[0] for s in SHOP if s[0] not in n]
    return n, "não achados", falta

if __name__ == "__main__":
    k = {"a": {"b": [[1, 0, 9, 0, 3, [-160, -130, -90, -70, -60, -110, -125, -170]], [1, 0, 9, 0, 3, [-400, -200, 100, -200, 100, 300, -400, 300]], [0, 0, 3, 0, 3, [-1070, 1800, -1060, 1800, -1060, 1810, -1070, 1810]], [0, 0, 3, 0, 3, [-1600, 4140, -1590, 4140, -1590, 4146, -1600, 4146]]]}}
    antes(k, [], lambda x, z: "a"); assert len(k["a"]["b"]) == 3 and k["a"]["b"][-1][4] == 500   # casa falsa do Vale Sul sai, galpão fica
    r = aplica(k); assert len(k["a"]["b"]) == 2 and k["a"]["b"][1][0] == 3 and k["a"]["b"][0][4] == 501 and k["a"]["b"][0][6] == 0xe4d9c6, k; print("ok", round(GAR.area))
