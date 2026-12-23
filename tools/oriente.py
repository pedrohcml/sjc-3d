"""Shopping Jardim Oriente e Shibata (satélite de 2026 e fotos de fachada): massa dos prédios em blocos, calçadas, pátio de carga e jardim.
As fachadas são desenhadas em web/js/oriente.js.  Teste: python tools/oriente.py"""
import numpy as np, shapely
import linhaverde, terra

# contorno, altura, seed 5xx (parede lisa), cor
BLOCO = {
    "norte": ([(-1794, 3889), (-1702, 3884.5), (-1701, 3912), (-1795, 3912)], 12, 540, 0xd2c8c4),                     # âncoras e Poupatempo
    "entrada": ([(-1702, 3884.5), (-1675, 3908), (-1672.5, 3912), (-1701, 3912)], 7.4, 541, 0x9c3048),                # parede vermelha chanfrada
    "leste": ([(-1701, 3912), (-1672.5, 3912), (-1670, 3994), (-1699, 3994)], 9, 542, 0xbdb7a6),
    "miolo": ([(-1796, 3912), (-1701, 3912), (-1699, 3994), (-1629, 3993), (-1629, 4087), (-1633, 4090), (-1632.5, 4107), (-1779, 4112), (-1779, 4097), (-1786, 4097)], 9.5, 504, 0xe6dfcf),
    "cinema": ([(-1788, 3988), (-1757, 3987), (-1753, 4083), (-1784, 4084.5)], 14, 543, 0xdad7d0),
    "shibata": ([(-1779, 4112), (-1632.5, 4107), (-1628, 4199), (-1776, 4206)], 10.5, 544, 0xb4b8bc),
    "sudoeste": ([(-1868, 4113), (-1779, 4112), (-1776, 4206), (-1803, 4207.2), (-1801, 4229), (-1887, 4232), (-1890, 4128), (-1870, 4128)], 10.5, 515, 0xb4b8bc),
    "galeria": ([(-1629, 4036.5), (-1621, 4036.5), (-1619.5, 4087), (-1629, 4087)], 6.4, 545, 0xeae5d8),
    "coronel": ([(-1621, 4036.5), (-1607.5, 4036.5), (-1606, 4086), (-1619.5, 4086.5)], 4.8, 546, 0xb5764f),
    "roxo": ([(-1629, 4031.8), (-1609, 4031.8), (-1609, 4036.5), (-1629, 4036.5)], 7.6, 547, 0x7d3f78),
    "docas": ([(-1821, 4040), (-1802, 4039), (-1802.6, 4028), (-1797, 4028), (-1791, 4091), (-1779, 4097), (-1779, 4112), (-1841, 4112.6), (-1841, 4102), (-1799, 4101), (-1800.5, 4062), (-1820, 4063)], 6, 516, 0xeae4d8),
    "docas oeste": ([(-1899.5, 4143), (-1889.7, 4143), (-1888, 4200), (-1898, 4200)], 5, 548, 0xeae4d8)}
REDFIT = shapely.Point(-1660, 4280)
TERRENO = shapely.Polygon([(-1822, 3805), (-1822, 3880), (-1816, 4012), (-1912, 4128), (-1912, 4236), (-1862, 4240), (-1852, 4324), (-1834, 4342), (-1572, 4307), (-1572, 4092), (-1552, 4085), (-1552, 3761)])
CARGA = shapely.Polygon([(-1803, 3905), (-1780, 3905), (-1770, 4145), (-1880, 4145), (-1880, 4234), (-1911.7, 4234), (-1911.7, 4138.2), (-1910.3, 4136.5), (-1900.7, 4124.9), (-1890.7, 4114.3), (-1829.8, 4038.2), (-1809, 4018.5), (-1803.5, 4006)])      # asfalto do pátio de caminhões
JARDIM = shapely.Polygon([(-1603, 4033), (-1575, 4031), (-1575, 4092), (-1603, 4092)])
ILHA = shapely.LineString([(-1692, 3880), (-1674.5, 3893.5)]).buffer(6.2)                                              # canteiro do embarque, em frente à entrada
CAMINHO = shapely.LineString([(-1690, 3891), (-1677, 3879)]).buffer(1.9)
R = lambda q: np.round(np.array(q, float), 2).ravel().tolist()
pol = lambda r: shapely.make_valid(shapely.Polygon(np.array(r, float).reshape(-1, 2)))
partes = lambda g: [p for p in shapely.get_parts(g) if p.geom_type == "Polygon" and p.area > .05]
galpao = lambda g: g.centroid.x > -1625 and g.centroid.x < -1560 and 4095 < g.centroid.y < 4312


def aplica(chunks, H, meta):
    C, CH, GX, GZ = meta["cell"], meta["ch"], meta["gx0"], meta["gz0"]; chave = lambda x, z: f"{int((x - GX) // CH)}_{int((z - GZ) // CH)}"
    chao = lambda x, z: (lambda k, w: (H.ravel()[k] * w).sum(1))(*terra.malha(None, meta, np.c_[x, z]))
    perto = [c for k, c in chunks.items() if TERRENO.buffer(60).intersects(shapely.box(*(lambda i, j: (GX + i * CH, GZ + j * CH, GX + i * CH + CH, GZ + j * CH + CH))(*map(int, k.split("_")))))]
    seeds = {b[2] for b in BLOCO.values()}
    # ---- desfaz a aplicação anterior: triângulos e bordas do fim das listas
    for c in perto:
        linhaverde.desfaz(c)
        if "jo" in c:
            a, b, d = c.pop("jo"); c["pv"], c["pi"], c["pe"] = c["pv"][:a], c["pi"][:b], c["pe"][:d]
            if isinstance(c.get("pk"), list): c["pk"] = c["pk"][:a // 3] if any(c["pk"][:a // 3]) else 0
        if c.get("il"): c["il"] = [f for f in c["il"] if not (len(f) > 3 and f[3] == "jo")]
    # ---- prédios
    for c in perto:
        B = []
        for b in c.get("b", []):
            if b[0] < 8:
                g = pol(b[5]); p = g.centroid
                if b[4] in seeds and TERRENO.buffer(5).contains(p): continue
                if b[4] == 92 and shapely.box(-1836, 3915, -1812, 4002).contains(p): continue          # prédio que o satélite não mostra
                if g.contains(REDFIT): b[2], b[4] = 7.2, 517; b[6:7] = [0xb81c26]
                elif galpao(g):                                 # antiga fábrica: paredes brancas com janela, telha de barro; os de cobertura lisa ficam sem telhado
                    liso = len(b[5]) != 8 or g.area > 620 and p.x > -1592 or g.area < 200 or p.y > 4254 or p.x < -1605 and 4157 < p.y < 4192; b[0], b[2], b[3], b[4] = (2, 4.6, 0, 549) if liso else (0, 4.2, 1, 401); b[6:7] = [0xe9e4d8 if liso else 0xf4f2ec]
            B.append(b)
        c["b"] = B
    G = {}
    for nome, (r, h, seed, cor) in BLOCO.items():
        g = G[nome] = pol(r); q = shapely.get_coordinates(shapely.segmentize(g.exterior, 4)); p = g.centroid; y = float(np.median(chao(*q.T))) + .3
        chunks[chave(p.x, p.y)]["b"].append([2, round(y, 2), h, 0, seed, R(r), cor])
    TODOS = shapely.union_all(list(G.values())); red = shapely.union_all([pol(b[5]) for c in perto for b in c["b"] if b[0] < 8 and b[4] == 517]); PRE = shapely.union_all([TODOS, red] + [pol(b[5]) for c in perto for b in c["b"] if b[0] < 8 and TERRENO.contains(pol(b[5]).centroid)])
    for c in perto:                                             # trilha que cruzava a pista do embarque
        if c.get("r"): c["r"] = [r for r in c["r"] if not (r[0] >= 9 and shapely.LineString(np.array(r[4], float).reshape(-1, 3)[:, [0, 2]]).intersection(shapely.box(-1716, 3870, -1664, 3914)).length > 5)]
        if c.get("swi"):
            f = shapely.box(-1716, 3868, -1664, 3912); q = np.array(c["swv"], float).reshape(-1, 3)[:, [0, 2]]; i = np.array(c["swi"]).reshape(-1, 3); c["swi"] = i[~shapely.intersects(shapely.polygons(q[i]), f)].ravel().tolist()
            e = np.array(c["swe"]).reshape(-1, 2); m = q[e].mean(1); k = ~shapely.contains_xy(f, m[:, 0], m[:, 1]); c["swe"] = e[k].ravel().tolist()
    # ---- o que já tem piso: pátios e vias
    piso, via, alt = [], [], []
    for c in perto:
        if c.get("pi"):
            v = np.array(c["pv"], float).reshape(-1, 3); t = v[np.array(c["pi"]).reshape(-1, 3)]; k = shapely.intersects_xy(TERRENO.buffer(20), t[:, :, 0].mean(1), t[:, :, 2].mean(1)); piso += list(shapely.polygons(t[k][:, :, [0, 2]])); alt.append(t[k].reshape(-1, 3))
        if c.get("vg"): v = np.array(c["vg"], float).reshape(-1, 4, 3); k = shapely.intersects_xy(TERRENO.buffer(20), v[:, 0, 0], v[:, 0, 2]); piso += list(shapely.polygons(v[k][:, :, [0, 2]])); alt.append(v[k].reshape(-1, 3))
        for r in c.get("r", []):
            q = np.array(r[4], float).reshape(-1, 3)
            if r[0] == 9 or r[2] & 1 or not shapely.intersects_xy(TERRENO.buffer(20), q[:, 0], q[:, 2]).any(): continue
            l = shapely.LineString(q[:, [0, 2]]); via.append(l.buffer(r[1] / 2 - .1, cap_style="flat"))
            s = shapely.get_coordinates(l.segmentize(2)); d = np.r_[0, np.cumsum(np.hypot(*np.diff(q[:, [0, 2]], axis=0).T))]; e = np.r_[0, np.cumsum(np.hypot(*np.diff(s, axis=0).T))]; alt.append(np.c_[s[:, 0], np.interp(e, d, q[:, 1]), s[:, 1]])
    alt = np.concatenate(alt); arv = shapely.STRtree(shapely.points(alt[:, [0, 2]])); feito = shapely.union_all(piso + via).buffer(.6).buffer(-.58)                          # frestas entre vagas são asfalto, não calçada
    feito0 = shapely.union_all(piso + via).buffer(.02); fresta = feito.difference(feito0).difference(PRE).intersection(TODOS.union(red).buffer(12)); livre = TERRENO.difference(shapely.union_all([PRE, feito, JARDIM]))
    beira = TODOS.buffer(7, join_style="mitre").union(red.buffer(3.6, join_style="mitre")).union(shapely.box(-1803, 4198, -1621, 4224))       # diante do Shibata a calçada vai até a rua
    frente_ = shapely.box(-1712, 3868, -1664, 3914).intersection(livre)                                                # pista do embarque
    A = {0: shapely.union_all([livre.intersection(CARGA), fresta, frente_.difference(ILHA).difference(TODOS.buffer(2.2, join_style="mitre"))])}
    A[0] = A[0].union(livre.intersection(shapely.union_all([shapely.box(-1622, 4151, -1586, 4203), shapely.box(-1626, 4246, -1613, 4312), shapely.box(-1796, 3866, -1700, 3888).difference(TODOS.buffer(4))])))          # pátio asfaltado dos galpões
    A[2] = livre.intersection(shapely.union_all([shapely.box(-1606, 4136, -1588, 4151), shapely.box(-1623, 4099, -1613, 4152), shapely.box(-1623, 4203, -1612, 4250), shapely.box(-1603, 4203, -1588, 4255)])).difference(A[0])      # pátio de concreto
    A[1] = livre.intersection(beira.union(ILHA)).difference(A[0].union(A[2])); verde = ILHA.difference(shapely.union_all([CAMINHO, feito, PRE])).buffer(-.35)
    vaga = A[1].buffer(-.3).difference(shapely.union_all([ILHA, shapely.box(-1698, 4200, -1673, 4215.5), shapely.LineString([(-1702, 3884.5), (-1675, 3908)]).buffer(11)]))
    mudas = [p for c in perto if c.get("t") for p in np.array(c["t"], float).reshape(-1, 5)[:, [0, 2]] if vaga.contains(shapely.Point(p))]                    # canteiro em volta de cada árvore da calçada
    verde = verde.union(shapely.union_all(shapely.points(mudas)).buffer(1.5).intersection(vaga))
    t = chunks[chave(-1601, 4115)]["t"]                          # quatro árvores entre os galpões do norte
    for z in (4105.5, 4112.5, 4119.5, 4127):
        if not (np.hypot(*(np.array(t).reshape(-1, 5)[:, [0, 2]] - (-1601.3, z)).T) < 1).any(): t += [-1601.3, round(float(chao([-1601.3], [z])[0]), 2), z, 4.2, t[4]]
    # ---- árvores e trilhas em cima do que virou prédio, calçada ou asfalto
    tapa = shapely.union_all([PRE, *A.values()]).buffer(.6).difference(verde.buffer(.1)); na = 0
    for c in perto:
        if c.get("t"): t = np.array(c["t"], float).reshape(-1, 5); k = ~shapely.contains_xy(tapa, t[:, 0], t[:, 2]); na += int((~k).sum()); c["t"] = t[k].ravel().tolist()
    pes = shapely.STRtree(shapely.points([p for c in perto if c.get("t") for p in np.array(c["t"], float).reshape(-1, 5)[:, [0, 2]]]))      # retalho sem árvore vira asfalto; com árvore, é canteiro da vaga
    solto = shapely.union_all([p for g, a in ((A[1], 16), (livre, 60)) for p in partes(g) if p.area < a and not len(pes.query(p.buffer(.8), "intersects"))]); A[0] = A[0].union(solto); A[1] = A[1].difference(solto)

    def cota(x, z):
        i, d = arv.query_nearest(shapely.points(x, z), return_distance=True, all_matches=False); y = np.empty(len(x)); k = np.empty(len(x)); y[i[0]] = alt[i[1], 1]; k[i[0]] = d; g = chao(x, z) + .12
        return np.maximum(g + (y - g) * np.clip(1.15 - k / 6, 0, 1), g - .04)
    def tris(g):                                                # recorte pela malha do terreno: a chapa acompanha o chão
        x0, z0, x1, z1 = g.bounds; o = []
        for i in range(int((x0 - GX) // C), int((x1 - GX) // C) + 1):
            for j in range(int((z0 - GZ) // C), int((z1 - GZ) // C) + 1):
                x, z = GX + i * C, GZ + j * C
                for m in ([(x, z), (x + C, z), (x, z + C)], [(x + C, z), (x + C, z + C), (x, z + C)]):
                    for p in partes(shapely.intersection(g, shapely.Polygon(m), grid_size=.01)): o += [np.array(t.exterior.coords)[:3] for t in shapely.get_parts(shapely.constrained_delaunay_triangles(p))]
        return o
    n = {}
    P = {k: [t for p in partes(shapely.make_valid(g.buffer(-.05).buffer(.05))) for t in tris(p)] for k, g in A.items()}
    por = {}
    for k, T in P.items():
        for t in T: por.setdefault(chave(*t.mean(0)), []).append((k, t))
    ar = {}
    for T in P.values():
        for t in T:
            for a, b in zip(t, np.roll(t, -1, 0)): e = tuple(sorted((tuple(np.round(a, 2)), tuple(np.round(b, 2))))); ar[e] = ar.get(e, 0) + 1
    for key, T in por.items():
        c = chunks[key]; pv, pi, pe = c.setdefault("pv", []), c.setdefault("pi", []), c.setdefault("pe", []); c["jo"] = [len(pv), len(pi), len(pe)]; m = len(pv) // 3
        pk = c["pk"] if isinstance(c.get("pk"), list) else [0] * m; q = np.concatenate([t for _, t in T]); y = cota(*q.T)
        pv += np.round(np.c_[q[:, 0], y, q[:, 1]], 2).ravel().tolist(); pi += list(range(m, m + len(q))); pk += [k for k, _ in T for _ in range(3)]; c["pk"] = pk
        for (a, b), s in ar.items():
            if s == 1 and chave((a[0] + b[0]) / 2, (a[1] + b[1]) / 2) == key: e = np.array([a, b]); ye = cota(*e.T); g = np.minimum(chao(*e.T) - .2, ye - .3); pe += np.round([a[0], ye[0], a[1], g[0], b[0], ye[1], b[1], g[1]], 2).tolist()
    for p in partes(verde):                                     # grama do canteiro
        t = np.concatenate(tris(p)); chunks[chave(*t.mean(0))].setdefault("il", []).append([24, np.round(np.c_[t[:, 0], cota(*t.T) + .13, t[:, 1]], 2).ravel().tolist(), None, "jo"])
    return {"calçada m²": round(A[1].area), "asfalto m²": round(A[0].area), "árvores fora": na, "sobra sem piso junto à parede m²": round(TODOS.buffer(2).difference(shapely.union_all([PRE, feito, A[0], A[1], JARDIM]).buffer(.1)).intersection(TERRENO).area, 1)}


if __name__ == "__main__":
    import json, pathlib, sys, copy
    O = pathlib.Path(__file__).parents[1] / "web/data"; meta = json.loads((O / "meta.json").read_text(encoding="utf-8")); H = (np.fromfile(O / "height.bin", "<u2").astype(np.float32) * meta["hscale"] + meta["hmin"]).reshape(meta["nz"], meta["nx"])
    c = {f"{i}_{j}": json.loads((O / f"chunks/{i}_{j}.json").read_text(encoding="utf-8")) for i in (20, 21, 22) for j in (27, 28)}
    r = aplica(c, H, meta); d = copy.deepcopy(c); r2 = aplica(d, H, meta); assert json.dumps(c, sort_keys=True) == json.dumps(d, sort_keys=True), "não é idempotente"; assert r["sobra sem piso junto à parede m²"] < 40, r
    if "--grava" in sys.argv:
        for k, v in c.items(): (O / f"chunks/{k}.json").write_text(json.dumps(v, separators=(",", ":")), encoding="utf-8")
    print("ok", r)
