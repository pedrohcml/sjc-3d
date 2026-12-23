"""Shoppings: acerta altura/cor/parede dos prédios (Street View e satélite) e abre espaço para a garagem do CenterVale (web/js/shoppings.js)."""
import json, re, numpy as np, shapely
from pathlib import Path
_js = (Path(__file__).parents[1] / "web/js/shoppings.js").read_text(encoding="utf-8")
_g = {k: float(v) for k, v in re.findall(r"\b(ox|oz|ux|uz|vx|vz|L|W): (-?[\d.]+)", _js[_js.index("const G ="):][:400])}
_p = lambda u, v: (_g["ox"] + u * _g["ux"] + v * _g["vx"], _g["oz"] + u * _g["uz"] + v * _g["vz"])
JARDIM = [shapely.LineString(np.array(v[1:]).reshape(-1, 2)).buffer(v[0], cap_style="round") for v in json.loads(re.search(r"const JARDIM = (\[\[.*?\]\]);", _js, re.S)[1])]   # canteiros gramados do Colinas
FOSSO = shapely.Polygon(json.loads(re.search(r"const FOSSO = (\[.*?\]\]);", _js, re.S)[1]))   # pátio de serviço rebaixado do Colinas
GAR = shapely.Polygon([_p(0, 0), _p(_g["L"], 0), _p(_g["L"], _g["W"]), _p(0, _g["W"])])
# ponto dentro do prédio, área mínima, tipo, altura, seed (5xx parede cega, 6xx torre de faixas, 2xx vidro), cor
SHOP = [("CenterVale", (-150, 20), 3e4, 2, 11.5, 501, 0xe4d9c6), ("Vale Sul", (-1300, 1840), 3e4, 2, 12, 502, 0xf7f1e2), ("Colinas", (-2960, 420), 1e4, 2, 15, 503, 0xf1ece0),
        ("torre Colinas", (-2872, 571), 800, 2, 76, 600, 0xf2f2f0), ("Jardim Oriente", (-1700, 4060), 3e4, 2, 11, 504, 0xf1ece0),
        ("Shopping Centro", (-590, -1720), 2e3, 2, 13, 505, 0xe0d2b8), ("Faro", (-530, -2030), 2e3, 2, 10, 506, 0xeeeeec), ("Aquarius Open Mall", (-2180, 1581), 800, 2, 6, 200, 0x9a8c82),
        ("Esplanada", (-1900, -335), 800, 2, 6.2, 508, 0xe9e1d2), ("Madrid Open Mall", (-6200, 455), 1000, 2, 8, 200, 0x4a4e55),
        # construções dentro dos terrenos
        ("Atacadão", (-1235, 1710), 5e3, 2, 12, 510, 0x9aa0a8), ("Brescia", (-1510, 1735), 300, 2, 6, 100, 0x7a2c2c), ("Coworking Vale Sul", (-1465, 1800), 500, 2, 7, 200, 0xe9e2d2),
        ("Capital Veículos", (-1100, 2100), 900, 2, 5, 100, 0xf4f3ef), ("Tok&Stok", (-270, -150), 900, 2, 8, 511, 0xf4f2ec), ("Rede Vanguarda", (-325, -100), 900, 2, 8, 200, 0xe6e4de),
        ("casa de máquinas CenterVale", (-197, 88), 200, 2, 6, 512, 0xd9d0c0), ("caixa d'água CenterVale", (-182, 109), 150, 2, 9, 512, 0xcfcabd),
        ("Golden Tulip", (-3018, 408), 500, 2, 40, 521, 0xe6d0ac), ("bloco redondo Colinas", (-2952, 530), 100, 2, 21.5, 513, 0xf1efe8), ("Coco Bambu e Vasto", (-2812, 682), 700, 2, 6, 514, 0x54403a), ("prédio branco do Colinas", (-2826, 656), 200, 2, 6.5, 522, 0xf1f0ec),
        ("Colégio ELO", (-1840, 4170), 5e3, 2, 10, 515, 0xf1ece0), ("anexo Jardim Oriente", (-1798, 4080), 800, 2, 8, 516, 0xf1ece0), ("Redfit", (-1660, 4280), 1500, 2, 8, 517, 0xc62a2c)]
# terrenos (contorno do quarteirão menos os vizinhos): casa e edícula aqui dentro são cobertura de vaga, guarita ou quiosque que o mapa-base confundiu; quem desenha é shoppings.js
SITIO = {"CenterVale": [(-380, -74), (-305, -149), (-255, -195), (-110, -186), (-95, -170), (61, -20), (30, 12), (-126, 178), (-357, -51)],
         "Vale Sul": [(-1550, 1758), (-1557, 1790), (-1547, 1819), (-1170, 2188), (-1155, 2150), (-1138, 2140), (-1066, 2064), (-1038, 2048), (-1026, 2016), (-980, 1974), (-928, 1950), (-904, 1921), (-896, 1905), (-1290, 1518), (-1314, 1519)],
         "Colinas": [(-3197, 266), (-2804, 720), (-2729, 602), (-2729, 588), (-3100, 203)],
         "Jardim Oriente": [(-1822, 3805), (-1822, 3880), (-1816, 4012), (-1912, 4128), (-1912, 4236), (-1862, 4240), (-1852, 4324), (-1834, 4342), (-1572, 4307), (-1572, 4092), (-1552, 4085), (-1552, 3761)]}
SITIO = {k: shapely.Polygon(v) for k, v in SITIO.items()}
def galpao(b, p): return b[0] in (0, 1) and SITIO["Jardim Oriente"].contains(p) and p.x > -1645 and p.y > 4095   # galpões de telha da antiga fábrica
_poly = lambda r: shapely.make_valid(shapely.Polygon(np.array(r).reshape(-1, 2)))

PODIO = [(-2989, 393), (-3001, 403.4), (-3023, 426), (-3019, 434), (-2996, 411), (-2985, 422), (-2974, 412), (-2986, 400), (-2984, 398)]   # liga o Golden Tulip ao Colinas; a frente dele é a entrada do estacionamento do hotel
SEM_ARVORE = [shapely.LineString([(-3046, 339), (-3005, 383)]).buffer(4), shapely.LineString([_p(36, 72), _p(92, 72)]).buffer(8)]   # passarela coberta do Colinas; cancelas da Rua Viena (lá são palmeiras)
CALCADA = {}   # calçada do Vale Sul e do Colinas: do pátio até a parede, no nível do pátio (tools/estac.py); a árvore que o mapa-base pôs ali e a ponta das trilhas saem
VAO = shapely.Polygon([(-1295, 1900), (-1262, 1920), (-1262, 1978), (-1280, 1978), (-1294, 1970), (-1293, 1915)])   # recorte da entrada curva
def calcada(chunks):
    T = [q for c in chunks.values() for b in c["b"] if b[0] < 8 for q in [_poly(b[5])]]; P = next((q for q in T if q.area > SHOP[1][2] and q.contains(shapely.Point(SHOP[1][1]))), None)
    if P is None: return
    A = P.buffer(16, join_style="mitre").union(VAO).difference(P).intersection(SITIO["Vale Sul"]); C = shapely.union_all([q for q in T if q.area > 90 and SITIO["Colinas"].contains(q.centroid)])
    A = A.union(C.buffer(16, join_style="mitre").difference(C).intersection(SITIO["Colinas"])); P = P.union(C); CALCADA.update(predio=P, area=A); fora = lambda a: ~shapely.intersects_xy(shapely.union_all([A, P, *SEM_ARVORE]), a[:, 0], a[:, 2])
    for c in chunks.values():
        if c.get("t"): t = np.array(c["t"], float).reshape(-1, 5); t = t[fora(t)]; c["t"] = t[~((t[:, 0] > -1311) & (t[:, 0] < -1290) & (t[:, 2] > 1676) & (t[:, 2] < 1782))].ravel().tolist()   # frente do Atacadão e Praça Jardim: sem árvores (satélite)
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

def nivela(chunks):
    """vias de dentro do Colinas ao longo da Av. Maj. Miguel Naked: 0,8 m abaixo da avenida, sem degrau entre um corredor e o outro (o terreno do satélite caía até a parede)"""
    o, u = np.array([-3019, 434.]), np.array([.704, .71]); n = np.array([-.71, .704]); pt = lambda r: np.array(r[4], float).reshape(-1, 3); dentro = lambda a: ((a[:, [0, 2]] - o) @ u, (a[:, [0, 2]] - o) @ n); rua = {}
    for c in chunks.values():
        for r in c.get("r", []):
            if r[0] == 3:
                a = pt(r); t, s = dentro(a); k = (t > -60) & (t < 260) & (s > 28) & (s < 42 + .085 * t)   # só a pista de cá: a de lá é 2 m mais alta e fazia degrau
                for i in np.nonzero(k)[0]: rua[round(t[i], 1)] = a[i, 1]
    if len(rua) < 9: return 0
    ts = np.array(sorted(rua)); ys = np.array([rua[t] for t in ts]); m = 0
    for c in chunks.values():
        for r in c.get("r", []):
            if r[0] != 8 or r[2] & 5: continue
            a = pt(r); t, s = dentro(a); w = np.clip((t + 35) / 20, 0, 1) * np.clip((216 - t) / 20, 0, 1) * ((s > -3) & (s < 60))
            if not w.any(): continue
            y = a[:, 1] + (np.interp(t, ts, ys) - .8 - a[:, 1]) * w; m = max(m, float(np.abs(y - a[:, 1]).max())); a[:, 1] = np.round(y, 2); r[4] = a.ravel().tolist()
    return round(m, 2)

def antes(chunks, BLD, chave):
    """antes de estac: a garagem ocupa o lugar dela (nada de vaga, canteiro ou árvore embaixo); letreiros soltos não grudam nos shoppings."""
    sai = lambda q: q.intersection(GAR).area > 0.5 * q.area
    for c in chunks.values(): c["b"] = [b for b in c["b"] if not sai(_poly(b[5])) and b[4] != 520]
    print("Colinas nivelado", nivela(chunks)); c = shapely.Polygon(PODIO).centroid; k = chave(c.x, c.y)
    if k in chunks: chunks[k]["b"].append([2, 565, 15.3, 0, 520, np.array(PODIO, float).ravel().tolist(), 0xf1ece0])
    for c in chunks.values():                                       # saída da Rua Viena: o mapa marcava as faixas como ponte e nasciam muretas atravessadas
        for r in c.get("r", []):
            if r[0] == 8 and r[2] & 1 and shapely.intersects_xy(SITIO["CenterVale"], *np.array(r[4], float).reshape(-1, 3)[[0, -1]][:, [0, 2]].T).all(): r[2] &= ~9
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
    antes(k, [], lambda x, z: "a"); assert len(k["a"]["b"]) == 4 and k["a"]["b"][-1][4] == 500   # casa falsa do Vale Sul sai, galpão fica
    r = aplica(k); assert len(k["a"]["b"]) == 3 and k["a"]["b"][1][0] == 3 and k["a"]["b"][0][4] == 501 and k["a"]["b"][0][6] == 0xe4d9c6, k; print("ok", round(GAR.area))
