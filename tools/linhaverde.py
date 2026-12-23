"""Linha Verde: corredor de concreto do VLP, medido no satélite de 2026 (eixo, larguras, estações, ponte do Senhorinha), passeio ao lado da ciclovia e trecho da Rodoviária.
O piso vai para os chunks (pv/pi/pk/pe); faixas, juntas, postes, estações e ônibus saem em web/data/linhaverde.json, desenhado por web/js/linhaverde.js.
Teste: python tools/linhaverde.py [--grava]"""
import json, pathlib, numpy as np, shapely
import terra

SAIDA = pathlib.Path(__file__).parents[1] / "web/data/linhaverde.json"
DS = 2.5
# eixo da pista, de sul (R. Caravelas) para norte; passa pelo meio das estações
EIXO = [(-3714, 6345), (-3680.6, 6292.7), (-3645.3, 6246.4), (-3597.7, 6192), (-3554.2, 6145.8), (-3521.6, 6105), (-3482.1, 6057.4), (-3443.7, 6000), (-3387.9, 5934.8), (-3330.8, 5867), (-3274.1, 5798.5), (-3231.4, 5744), (-3183, 5683), (-3108.7, 5592.2), (-3024, 5488), (-2976.3, 5428.4), (-2928, 5369.5), (-2896.8, 5331.6), (-2834.3, 5240.5), (-2795, 5199), (-2763.3, 5158.8), (-2726.4, 5112.5), (-2661.1, 5041.8), (-2584.4, 4952), (-2507.7, 4849.4), (-2443.7, 4777.8), (-2358, 4669), (-2291.9, 4581.4), (-2204.8, 4478), (-2138.2, 4398.8), (-2057.1, 4295.4), (-1995.4, 4215.5), (-1943.5, 4148.1), (-1905, 4104), (-1861.8, 4058), (-1840, 4020), (-1829.2, 3995.5), (-1821.6, 3965.6), (-1816.7, 3919.3), (-1812.9, 3845.9), (-1807.3, 3712), (-1803.8, 3611), (-1798.9, 3502), (-1793, 3379), (-1788.5, 3262), (-1791, 3200), (-1791, 3150), (-1784.5, 3100), (-1777.5, 3020), (-1773.5, 2946), (-1766, 2747), (-1756.3, 2548), (-1753.2, 2466), (-1749.7, 2403), (-1746.3, 2316)]
OESTE = [(-1748.3, 2318, 3.9), (-1750.5, 2262, 5), (-1752.3, 2234, 6.5), (-1748.4, 2190.6, 9.5), (-1746, 2142.7, 10.2), (-1743.5, 2087, 10), (-1742.7, 2044, 9.6), (-1740.6, 2010, 9.4), (-1740.4, 1986, 7.6)]      # sentido sul: baia de recarga ao lado
LESTE = [(-1744.4, 2318, 3.9), (-1742.4, 2250, 6), (-1736.2, 2204, 6.3), (-1732.6, 2142.7, 6.3), (-1731.5, 2087, 6.3), (-1729.8, 2044, 6), (-1726.7, 2019, 6), (-1724, 1950.8, 6.2), (-1721.2, 1929, 6.2), (-1716, 1915, 6.2)]
RETORNO = shapely.Polygon([(-1752, 2219), (-1734, 2219), (-1732, 2202), (-1751, 2199)])
NORTE = [(-54, -392, 7), (-4.3, -418.6, 7), (36.5, -441.7, 7), (58.3, -453.9, 7), (77.3, -467.5, 7), (92.3, -490.6, 7), (100.4, -513.8, 7), (106.5, -540, 7), (112, -560, 7), (121, -580, 7), (136, -594, 7), (161, -604, 6.6), (197.8, -618.8, 6.6), (226, -634.5, 6), (251, -649, 4.5)]
CALC_N = [[(-17.9, -396.8), (60, -435.5), (82.8, -447.1)], [(98.5, -460), (100.8, -489.3), (110.5, -513.8), (115.5, -541), (118, -562)]]
CICLO_OV = [(-3705.8, 6349.4), (-3587.2, 6201.8), (-3445.5, 6027.6), (-3211.3, 5737.9), (-3064.8, 5556.7), (-2927.1, 5386.4), (-2909.8, 5361.3), (-2892.8, 5336.8), (-2874.9, 5317.9), (-2853.8, 5296), (-2840, 5280.3), (-2761.1, 5181.4), (-2735.9, 5150.2), (-2490.7, 4847), (-2255.7, 4556.6), (-2171.9, 4452.9), (-2034.5, 4283), (-1855.7, 4061.9), (-1836.7, 4038.4), (-1819.5, 4013.6), (-1817.4, 3987.1), (-1813.7, 3946.7), (-1813.2, 3921.8), (-1807.6, 3792.7), (-1801.6, 3653.1), (-1796.3, 3530.3), (-1790.5, 3398.2)]
CICLO_N = [(-1731.2, 2215), (-1727.2, 2142), (-1726.3, 2087), (-1724.4, 2044), (-1721.4, 2010), (-1719, 1950), (-1717.5, 1931.5), (-1684.5, 1877.6)]
# nome, centro, comprimento, largura; as do corredor ficam no eixo, as outras no canteiro da avenida (None: direção do polígono do mapa)
EST = [("VALE DO SOL", (-3680.6, 6292.7), 24, 4.2, None), ("JARDIM MORUMBI", (-2763.3, 5158.8), 24, 4.2, None), ("JARDIM ORIENTE", (-1943.5, 4148.1), 24, 4.2, None), ("JARDIM AMÉRICA", (-1791.5, 3171.7), 24, 4.2, None),
       ("JARDIM SATÉLITE", (-1735.3, 2043.9), 23.6, 3.6, (-.03, 1)), ("ELDORADO", (-3263.6, 6934.2), 24, 3.5, (-.272, .962)), ("ELDORADO", (-3271.8, 6961.5), 24, 3.5, (-.272, .962)), ("SUL", (-2143.4, 8318.2), 47, 4.3, (.669, .743)), ("DUTRA", (-1595, 1799.6), 24, 3.4, (.703, -.711)),
       ("NELSON D'ÁVILA", (-468.2, 395.8), 13, 3.6, (.605, .796)), ("OSWALDO CRUZ", (-77.9, 127), 23.6, 3.7, (.7, -.715)), ("RODOVIÁRIA", (193.9, -625.9), 23.9, 4, (.883, -.469)), ("MAURÍCIO CURY", (-424.5, -1441.5), 25.8, 5, (.715, -.7))]
PONTE_Z = (2428, 2524)                                         # córrego Senhorinha: 91 m, pista e ciclovia no mesmo tabuleiro


def liso(v, m):                                                # média gaussiana de m metros numa série a cada DS
    n = max(1, int(3 * m / DS)); k = np.exp(-.5 * (np.arange(-n, n + 1) * DS / m) ** 2); k /= k.sum(); v = np.asarray(v, float)
    return np.convolve(np.r_[2 * v[0] - v[n:0:-1], v, 2 * v[-1] - v[-2:-n - 2:-1]] if len(v) > n + 1 else np.pad(v, n, "edge"), k, "valid")


class Fita:
    """faixa ao longo de uma linha: em cada estação s, de a(s) a b(s) para a direita; altura = y(s) + k(s) * afastamento"""
    def __init__(f, q, m=9):
        l = shapely.LineString(np.array(q, float)[:, :2]); n = int(np.ceil(l.length / DS)) + 1; P = shapely.get_coordinates(shapely.line_interpolate_point(l, np.linspace(0, l.length, n)))
        f.P = np.c_[liso(P[:, 0], m), liso(P[:, 1], m)]; f.L = shapely.LineString(f.P); f.s = np.r_[0, np.cumsum(np.hypot(*np.diff(f.P, axis=0).T))]; T = np.gradient(f.P, axis=0); f.T = T / np.hypot(*T.T)[:, None]; f.N = np.c_[-f.T[:, 1], f.T[:, 0]]
        f.w = np.interp(f.s / f.s[-1], shapely.line_locate_point(l, shapely.points(np.array(q, float)[:, :2]), normalized=True), np.array(q, float)[:, 2]) if len(q[0]) > 2 else None
        if f.w is not None: f.a, f.b = -f.w / 2, f.w / 2
    em = lambda f, t: f.P + f.N * np.broadcast_to(t, f.s.shape)[:, None]
    pol = lambda f, a, b, i=slice(None): shapely.make_valid(shapely.Polygon(np.r_[f.em(a)[i], f.em(b)[i][::-1]]))
    def st(f, x, z):
        p = shapely.points(x, z); s = shapely.line_locate_point(f.L, p); c = np.c_[np.interp(s, f.s, f.P[:, 0]), np.interp(s, f.s, f.P[:, 1])]; n = np.c_[np.interp(s, f.s, f.N[:, 0]), np.interp(s, f.s, f.N[:, 1])]
        return s, ((np.c_[x, z] - c) * n).sum(1)
    def cota(f, x, z): s, t = f.st(np.asarray(x, float), np.asarray(z, float)); return np.interp(s, f.s, f.y) + np.interp(s, f.s, f.k) * t
    def perfil(f, chao, vias, sobe=.03, m=8):
        """acompanha o terreno sem ondinhas, nunca abaixo dele, e chega nas ruas que cruza na altura delas"""
        t = f.a[:, None] + (f.b - f.a)[:, None] * np.linspace(0, 1, 7); Q = f.P[:, None] + f.N[:, None] * t[..., None]; e = chao(*Q.reshape(-1, 2).T).reshape(t.shape) + .12
        tm = t - t.mean(1, keepdims=True); k = np.clip(liso((tm * e).sum(1) / (tm * tm).sum(1), m), -.05, .05); f.cruza = np.zeros(len(f.s), bool); f.vias = []
        pin = np.full(len(f.s), np.nan); kp = np.zeros(len(f.s))
        for l, r, q in vias:
            if l.distance(f.L) > r: continue
            i = np.nonzero(shapely.dwithin(l, shapely.points(f.P), r + .6))[0]
            if not len(i): continue
            c = np.r_[0, np.cumsum(np.hypot(*np.diff(q[:, [0, 2]], axis=0).T))]; h = lambda p: np.interp(shapely.line_locate_point(l, shapely.points(p)), c, q[:, 1])
            y = h(f.P[i]); o = np.minimum(3, f.b[i] - .1)[:, None] * f.N[i]; kp[i] = np.clip((h(f.P[i] + o) - y) / np.minimum(3, f.b[i] - .1), -.06, .06); pin[i] = np.fmax(pin[i], y + sobe); f.cruza[i] = True
        i = np.nonzero(f.cruza)[0]
        d = np.abs(f.s[:, None] - f.s[i]).min(1) if len(i) else np.full(len(f.s), 99.); p = np.clip(1 - d / 20, 0, 1); p = p * p * (3 - 2 * p); w = np.where(f.cruza, 1, p)
        if len(i): j = i[np.abs(f.s[:, None] - f.s[i]).argmin(1)]; k = k * (1 - w) + kp[j] * w
        if getattr(f, "ponte", None) is not None: k = k * np.clip(np.abs(np.arange(len(k)) - np.clip(np.arange(len(k)), f.ponte[0], f.ponte[-1])) / 10, 0, 1)      # a inclinação lateral some até a cabeceira
        env = (e - k[:, None] * t).max(1)
        if getattr(f, "ponte", None) is not None: g = f.ponte; u, v = g[0], g[-1]; k[g] = 0; env[g] = np.maximum(np.linspace(env[u], env[v], len(g)) + .05, e.max(1)[g])
        y = liso(env, m)
        for _ in range(6): d_ = np.maximum(env - y, 0); y = y + liso(np.maximum.reduce([np.roll(d_, o) for o in (-2, -1, 0, 1, 2)]), m / 2)
        y = np.maximum(y, env)
        if len(i): y = np.where(f.cruza, np.maximum(pin, env - .09), np.maximum(y + (pin[j] - y[j]) * p, env - .07))
        if getattr(f, "ponte", None) is not None:
            for u, v in ((f.ponte[0] - 10, f.ponte[0] + 1), (f.ponte[-1] - 1, f.ponte[-1] + 10)): y[u:v + 1] = np.maximum(y[u:v + 1], np.linspace(y[u], y[v], v + 1 - u))                      # sem barriga entre o corredor e o tabuleiro
        f.y, f.k = y, k; return f


def _principal():
    f = Fita(EIXO); f.sc = [float(f.L.project(shapely.Point(p))) for _, p, *_ in EST[:4]]; d = np.min([np.abs(f.s - c) for c in f.sc], 0); u = np.clip((62 - d) / 40, 0, 1); u = u * u * (3 - 2 * u)      # abre em duas pistas em volta da estação
    f.meio = 1.875 + u * 3.775; f.larg = 3.75 + u * 3.25; f.fora = f.meio + f.larg / 2; f.dentro = f.meio - f.larg / 2; f.d = d
    ov = shapely.LineString(CICLO_OV); tc = np.full(len(f.s), 10.)
    for i, (p, n) in enumerate(zip(f.P, f.N)):
        if p[1] > 3420: h = shapely.LineString([p, p + n * 24]).intersection(ov); tc[i] = shapely.Point(p).distance(h) if not h.is_empty else np.nan
    b = np.isnan(tc); tc[b] = np.interp(f.s[b], f.s[~b], tc[~b]); f.tc = np.maximum(liso(np.maximum(tc, f.fora + 2.4), 9), f.fora + 2)
    f.a, f.b = -f.fora, f.fora.copy(); f.ponte = np.nonzero((f.P[:, 1] > PONTE_Z[0]) & (f.P[:, 1] < PONTE_Z[1]))[0]; f.a[f.ponte] = -5.2; f.b[f.ponte] = 13.7; g = f.ponte; e = np.r_[g[0] - 4:g[0], g[-1] + 1:g[-1] + 5]; f.b[e] = 13.7
    return f


F = _principal(); FO, FL, FN = Fita(OESTE, 6), Fita(LESTE, 6), Fita(NORTE, 6)
CICLO = shapely.LineString(np.r_[F.em(F.tc)[F.P[:, 1] > 2325], np.array(CICLO_N)]); CICLO = shapely.LineString(Fita(np.array(CICLO.coords)[:, :2], 5).P)       # traçado usado por ciclo.py
TABULEIRO = F.pol(F.a, F.b, F.ponte)
CICLO_N1 = shapely.LineString(np.array(CICLO.coords)[:-20])
partes = lambda g: [p for p in shapely.get_parts(g) if p.geom_type == "Polygon" and p.area > .04]
R2 = lambda v: np.round(v, 2).ravel().tolist()


def pista():
    ilha = F.dentro > .2; furo = shapely.union_all([F.pol(-F.dentro, F.dentro, np.nonzero(np.abs(F.s - c) < 62)[0][ilha[np.abs(F.s - c) < 62]]) for c in F.sc]); liga = shapely.union_all([F.pol(np.full(len(F.s), -4.), np.full(len(F.s), 4.), np.nonzero((np.abs(F.s - c) > 11) & (np.abs(F.s - c) < 20) & (F.s > c if e else F.s < c))[0]) for c in F.sc for e in (0, 1)])
    return F.pol(F.a, F.b).difference(furo.difference(liga)), [(FO, FO.pol(FO.a, FO.b)), (FL, FL.pol(FL.a, FL.b).union(RETORNO).difference(FO.pol(FO.a, FO.b)))], FN.pol(FN.a, FN.b)


def plataformas():                                             # retângulos das estações, obstáculo para ciclo.py
    return [shapely.Polygon([(x + ux * a * L / 2 - uz * b * W / 2, z + uz * a * L / 2 + ux * b * W / 2) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]) for _, x, _, z, ux, uz, L, W, _ in json.loads(SAIDA.read_text(encoding="utf-8"))["est"]]


def fatias():                                                  # a pista em pedaços de 40 m, para livra.py tirar as torres de cima
    a, b, c = pista(); return [p for g in (a, *(g for _, g in b), c) for k in range(-4000, 400, 40) for p in partes(g.intersection(shapely.box(k, -1000, k + 40, 7000)))]


def desfaz(c):                                                 # tira do quarteirão o piso da Linha Verde (oriente.py também usa: ele regrava o piso que vem antes)
    if "lv0" in c:
        a, b, d = c.pop("lv0")
        if len(c["pv"]) >= a: c["pv"], c["pi"], c["pe"] = c["pv"][:a], c["pi"][:b], c["pe"][:d]; c["pk"] = c["pk"][:a // 3] if isinstance(c.get("pk"), list) and any(c["pk"][:a // 3]) else 0


def aplica(chunks, H, meta):
    CH, GX, GZ = meta["ch"], meta["gx0"], meta["gz0"]; chave = lambda x, z: f"{int((x - GX) // CH)}_{int((z - GZ) // CH)}"
    chao = lambda x, z: (lambda k, w: (H.ravel()[k] * w).sum(1))(*terra.malha(None, meta, np.c_[x, z]))
    quad = lambda k: (lambda i, j: shapely.box(GX + i * CH, GZ + j * CH, GX + i * CH + CH, GZ + j * CH + CH))(*map(int, k.split("_")))
    P0, P1, P2 = pista(); lanes = [(F, P0)] + P1 + [(FN, P2)]; zona = shapely.union_all([F.L, FO.L, FL.L, FN.L, CICLO] + [shapely.Point(p) for _, p, *_ in EST]).buffer(45)
    perto = {k: c for k, c in chunks.items() if zona.intersects(quad(k))}
    for c in perto.values():                                   # desfaz a aplicação anterior
        desfaz(c)
        for n in ("r", "g"):                                   # o mapa-base traz a pista oeste como rua sem nome
            if c.get(n): c[n] = [r for r in c[n] if not (r[0] == 6 and r[3] == -1 and isinstance(r[4], list) and len(r[4]) > 60 and shapely.LineString(np.array(r[4], float).reshape(-1, 3)[:, [0, 2]]).buffer(1).intersection(FO.L.buffer(8)).area > .5 * len(r[4]))]
    vias, reta = [], []
    for c in perto.values():
        for r in c.get("r", []):
            q = np.array(r[4], float).reshape(-1, 3)
            if (r[0] <= 8 or r[0] == 15) and not r[2] & 1: vias.append((shapely.LineString(q[:, [0, 2]]), r[1] / 2, q)); reta.append(r[0] == 6 and r[3] == -1)
    V = shapely.union_all([l.buffer(w - .05, cap_style="flat" if e else "round") for (l, w, _), e in zip(vias, reta) if l.distance(zona) == 0])
    # ---- estações de avenida: canteiro do jogo nem sempre coincide com o real; anda o mínimo para sair do asfalto
    est = []
    for i, (n, p, L, W, u) in enumerate(EST):
        p = np.array(p, float)
        if u is None: j = int(np.abs(F.s - F.sc[i]).argmin()); u = F.T[j]; p = F.P[j]
        u = np.array(u) / np.hypot(*u); v = np.array([-u[1], u[0]]); ret = lambda o, W=W, f=0, m=0: shapely.Polygon([p + v * o + u * m + u * a * (L / 2 + f) + v * b * (W / 2 + f) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]); o = m = 0
        if i > 4:
            t = np.arange(0, 9.1, .25); c = sorted(((abs(x) + abs(m) * .7 + (W - w) * 3, x, w, m) for x in np.r_[t, -t] for w in (W, 2.8, 2.2) for m in range(-15, 16, 3)), key=lambda q: q[0]); q = next((q for q in c if ret(q[1], q[2], .2, q[3]).intersection(V).area < .05), None)
            if q is None: print("  sem lugar:", n); continue
            _, o, W, m = q; print(" ", n, "deslocada", o, "ao longo", m, "largura", W)
        est.append((n, p + v * o + u * m, u, v, L, W, ret(o, W, 0, m), i))
    PLAT = shapely.union_all([e[6] for e in est])
    # ---- o que sai do caminho
    CI = CICLO.buffer(1.35); PS = Fita(np.array(shapely.offset_curve(CICLO_N1, -2.6 if shapely.offset_curve(CICLO_N1, -2.6).distance(F.L) > shapely.offset_curve(CICLO_N1, 2.6).distance(F.L) else 2.6).coords), 5); PS.a, PS.b = np.full(len(PS.s), -1.15), np.full(len(PS.s), 1.15)
    if PS.P[0][1] < PS.P[-1][1]: PS = None or (lambda g: (setattr(g, "a", PS.a), setattr(g, "b", PS.b), g)[2])(Fita(PS.P[::-1], 5))
    TUDO = shapely.union_all([g for _, g in lanes] + [PLAT]); CHEIO = shapely.union_all([shapely.Polygon(p.exterior) for p in partes(TUDO)]); SEM = shapely.union_all([CHEIO, FO.pol(FO.a - 7, FO.b + 1.5).intersection(shapely.box(-1790, 1999, -1700, 2250))]); rel = dict(predios=0, muros=0, arvores=0, trilhas=0)
    for k, c in perto.items():
        B = []
        for b in c.get("b", []):
            g = shapely.make_valid(shapely.Polygon(np.array(b[5], float).reshape(-1, 2))) if len(b[5]) > 5 else None
            if g is None or not g.intersects(TUDO): B.append(b); continue
            if b[0] < 8:
                a = g.intersection(TUDO).area
                if a > .25 * g.area or b[2] < 4: rel["predios"] += 1; print("  prédio fora", k, b[0], b[2], b[4], np.round(g.centroid.coords[0]), round(g.area)); continue
                d = max(partes(g.difference(TUDO.buffer(.5))), key=lambda q: q.area, default=None)
                if a > .5 and d is not None: b[5] = R2(shapely.get_coordinates(d.exterior)[:-1])
                B.append(b); continue
            rel["muros"] += 1; d = g.difference(TUDO.buffer(.4)); B += [[*b[:5], R2(shapely.get_coordinates(q.exterior)[:-1]), *b[6:]] for q in partes(d) if q.length > 2]
        if "b" in c: c["b"] = B
        T = []
        for r in c.get("r", []):                               # trilhas acabam na borda da pista
            if r[0] < 9 or r[0] == 11 or r[2] & 1: T.append(r); continue
            q = np.array(r[4], float).reshape(-1, 3); l = shapely.LineString(q[:, [0, 2]])
            if not l.intersects(CHEIO): T.append(r); continue
            rel["trilhas"] += 1; s = np.r_[0, np.cumsum(np.hypot(*np.diff(q[:, [0, 2]], axis=0).T))]
            for p in shapely.get_parts(l.difference(CHEIO)):
                if p.length < 2: continue
                m = shapely.get_coordinates(p); z = l.project(shapely.Point(m[0])), l.project(shapely.Point(m[-1])); T.append([*r[:4], R2(np.c_[m[:, 0], np.interp([l.project(shapely.Point(x)) for x in m], s, q[:, 1]), m[:, 1]]), *r[5:]])
        if "r" in c: c["r"] = T
        if c.get("swi"):                                       # calçada das transversais: aberta onde a pista passa
            v = np.array(c["swv"], float).reshape(-1, 3); i = np.array(c["swi"], int).reshape(-1, 3); g = shapely.polygons(v[i][:, :, [0, 2]]); m = shapely.area(shapely.intersection(shapely.make_valid(g), SEM)) > .01
            if m.any():
                nv, nb, base = [], [], c["swb"]; keep = i[~m].ravel().tolist()
                for t in np.nonzero(m)[0]:
                    A = v[i[t]]; M = np.c_[A[:, 0], A[:, 2], np.ones(3)]
                    if abs(np.linalg.det(M)) < 1e-6: continue
                    co = np.linalg.solve(M, A[:, 1]); cb = np.linalg.solve(M, np.array([base[j] for j in i[t]], float))
                    for p in partes(shapely.make_valid(g[t]).difference(SEM)):
                        for d in shapely.get_parts(shapely.constrained_delaunay_triangles(p)): q = shapely.get_coordinates(d)[:3]; h = np.c_[q, np.ones(3)]; keep += range(len(v) + len(nv), len(v) + len(nv) + 3); nv += np.c_[q[:, 0], h @ co, q[:, 1]].tolist(); nb += (h @ cb).tolist()
                e = np.array(c["swe"], int).reshape(-1, 2); d = shapely.contains_xy(SEM.buffer(.05), *((v[e[:, 0]] + v[e[:, 1]]) / 2)[:, [0, 2]].T)
                c["swv"] = c["swv"] + R2(np.array(nv)) if nv else c["swv"]; c["swb"] = base + np.round(nb, 2).tolist(); c["swi"] = [int(x) for x in keep]; c["swe"] = e[~d].ravel().tolist()
    # ---- alturas
    for f, _ in lanes: f.perfil(chao, vias)
    for f in (FO, FL): s, _ = F.st(*f.P[:1].T); d = np.clip(1 - f.s / 25, 0, 1); f.y += (float(F.cota(*f.P[:1].T)[0]) - f.y[0]) * d; f.k += (F.k[-1] - f.k[0]) * d       # emenda com a pista única
    PS.perfil(chao, [], m=5)
    d = shapely.distance(shapely.points(PS.P), TABULEIRO); w = np.clip(1 - np.maximum(d - 8, 0) / 25, 0, 1); w = w * w * (3 - 2 * w); PS.y = np.maximum(PS.y, PS.y + (F.cota(*PS.P.T) - PS.y) * w); PS.k *= 1 - w      # o passeio sobe até a cabeceira da ponte
    # ---- recorte e malha
    obra, tris = [], {}
    def malha(g, f, kind, base, mais=lambda s, t: 0):          # fatias de DS ao longo da fita: a altura fica exata em cada divisa
        T = []; W = 24.0
        for i in range(0, len(f.s) - 1, 2):
            j = min(i + 2, len(f.s) - 1); q = shapely.Polygon([f.P[i] - f.N[i] * W, f.P[j] - f.N[j] * W, f.P[j] + f.N[j] * W, f.P[i] + f.N[i] * W])
            for p in partes(shapely.intersection(g, q, grid_size=.01)): T += [shapely.get_coordinates(t)[:3] for t in shapely.get_parts(shapely.constrained_delaunay_triangles(p))]
        if not T: return
        q = np.concatenate(T); s, t = f.st(*q.T); y = np.interp(s, f.s, f.y) + np.interp(s, f.s, f.k) * t + mais(s, t); obra.append((T, y.reshape(-1, 3), kind, base))
    ar_ = []
    for f, g in lanes: malha(g.difference(V).difference(PLAT.buffer(.01) if f is not F else shapely.Polygon()), f, 3, 0)
    casas = shapely.union_all([shapely.make_valid(shapely.Polygon(np.array(b[5], float).reshape(-1, 2))).buffer(.25) for c in perto.values() for b in c.get("b", []) if len(b[5]) > 5 and zona.contains(shapely.Point(b[5][0], b[5][1]))])
    cal = [shapely.polygons(np.array(c["swv"], float).reshape(-1, 3)[np.array(c["swi"], int).reshape(-1, 3)][:, :, [0, 2]]) for c in perto.values() if c.get("swi")]; cal = np.concatenate(cal); cal = shapely.union_all(shapely.make_valid(cal[shapely.intersects(cal, CICLO.buffer(8))]))
    tira = shapely.union_all([V, casas, cal, TUDO, CI, F.pol(F.a - 3, F.b + 4, F.ponte)]); faixa = PS.pol(PS.a, PS.b)
    faixa = shapely.union_all([faixa, cal, CI]).buffer(1.1).buffer(-1.1).intersection(PS.pol(PS.a - 1.2, PS.b + 1.6))                                 # sem nesga de grama até a calçada da rua ou a ciclovia
    malha(shapely.union_all([p for p in partes(faixa.difference(tira)) if p.area > 6]), PS, 3, 0)
    for q in CALC_N: f = Fita(q, 5); f.a, f.b = np.full(len(f.s), -1.9), np.full(len(f.s), 1.9); f.perfil(chao, [], m=5); malha(f.pol(f.a, f.b).difference(shapely.union_all([V, casas, TUDO])), f, 3, 0)
    # ---- plataformas: 0,3 m acima da pista, com rampa nas duas pontas
    J = dict(est=[], zebra=[], junta=[], poste=[], guarda=[], pilar=[], sinal=[], bus=[])
    for n, p, u, v, L, W, g, i in est:
        f = F if i < 4 else FL if i == 4 else Fita([p - u * (L / 2 + 3), p + u * (L / 2 + 3)], 3)
        if i > 4:
            f.a, f.b = np.full(len(f.s), -W / 2), np.full(len(f.s), W / 2); f.perfil(chao, []); h = [np.interp(l.project(shapely.Point(p)), np.r_[0, np.cumsum(np.hypot(*np.diff(q[:, [0, 2]], axis=0).T))], q[:, 1]) for l, w, q in vias if l.distance(shapely.Point(p)) < w + W / 2 + 3]
            f.y = np.maximum(f.y, max(h) - .05) if h else f.y; f.y[:] = f.y.max(); f.k[:] = 0
        f0 = f; y0 = float(f.cota([p[0]], [p[1]])[0]); d = Fita([p - u * (L / 2 + 3), p + u * (L / 2 + 3)], .5); d.y = f.cota(*d.P.T); d.k = np.zeros(len(d.s)); m = d.s[-1] / 2; ex = shapely.Polygon([p + u * a * (L / 2 + 2.4) + v * b * W / 2 for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]).difference(V if i > 4 else shapely.Polygon())
        malha(ex, d, 2, 1, lambda s, t: .3 * np.clip((L / 2 + 2.4 - np.abs(s - m)) / 2.4, 0, 1)); J["est"].append([n, *np.round([p[0], y0 + .3, p[1], *u, L, W, (float(d.y[-2]) - float(d.y[1])) / (d.s[-2] - d.s[1])], 3).tolist()])
    por = {}
    for T, Y, kind, base in obra:
        ar = {}
        for t, y in zip(T, Y):
            por.setdefault(chave(*t.mean(0)), [[], []])[0].append((t, y, kind))
            for a in range(3): A, B = (tuple(np.round(t[(a + e) % 3], 2)) for e in (0, 1)); o = ar.setdefault((min(A, B), max(A, B)), [0, 0, 0]); o[0] += 1; o[1], o[2] = (y[a], y[(a + 1) % 3]) if A < B else (y[(a + 1) % 3], y[a])
        for (A, B), (n, ya, yb) in ar.items():
            if n > 1: continue
            m = (np.array(A) + B) / 2; g = np.minimum(chao(*np.array([A, B]).T) - .2, np.array([ya, yb]) - .3) if not shapely.contains_xy(TABULEIRO.buffer(.1), *m) else np.array([ya, yb]) - .9
            por.setdefault(chave(*m), [[], []])[1].extend(np.round([A[0], ya, A[1], g[0], B[0], yb, B[1], g[1]], 2).tolist())
    for k, (T, E) in por.items():
        c = chunks[k]; pv, pi, pe = c.setdefault("pv", []), c.setdefault("pi", []), c.setdefault("pe", []); c["lv0"] = [len(pv), len(pi), len(pe)]; m = len(pv) // 3; pk = c["pk"] if isinstance(c.get("pk"), list) else [0] * m
        for t, y, kind in T: pv += np.round(np.c_[t[:, 0], y, t[:, 1]], 2).ravel().tolist(); pk += [kind] * 3
        pi += range(m, m + 3 * len(T)); pe += E; c["pk"] = pk
    # ---- árvores: saem do piso; mudas no canteiro entre a pista e a ciclovia (satélite)
    tapa = shapely.union_all([TUDO, PS.pol(PS.a, PS.b).difference(casas)]).buffer(.9)
    for c in perto.values():
        if c.get("t"): t = np.array(c["t"], float).reshape(-1, 5); m = ~shapely.contains_xy(tapa, t[:, 0], t[:, 2]); rel["arvores"] += int((~m).sum()); c["t"] = t[m].ravel().tolist()
    tr = shapely.STRtree(shapely.points([p for c in perto.values() if c.get("t") for p in np.array(c["t"], float).reshape(-1, 5)[:, [0, 2]]])); rel["mudas"] = 0; longe = shapely.union_all([V, casas]).buffer(4)
    for i in range(8, len(F.s) - 8, 5):
        a, b = F.fora[i], F.tc[i] - 1.25; h = (i * 7919) % 11
        if b - a < 2.6 or h > 7 or F.d[i] < 45 or F.P[i][1] < 2540: continue
        p = F.P[i] + F.N[i] * ((a + b) / 2)
        if longe.contains(shapely.Point(p)) or len(tr.query(shapely.Point(p), predicate="dwithin", distance=2.5)): continue
        chunks[chave(*p)].setdefault("t", []).extend(np.round([p[0], float(chao(p[:1], p[1:])[0]), p[1], 3.2 + h * .22, 1.1 + h * .1], 2).tolist()); rel["mudas"] += 1
    # ---- desenho por cima do piso
    def q4(f, s0, s1, t0, t1, e=.035): s = np.array([s0, s1, s1, s0]); t = np.array([t0, t0, t1, t1]); x = np.c_[np.interp(s, f.s, f.P[:, 0]), np.interp(s, f.s, f.P[:, 1])] + np.c_[np.interp(s, f.s, f.N[:, 0]), np.interp(s, f.s, f.N[:, 1])] * t[:, None]; return x, R2(np.c_[x[:, 0], np.interp(s, f.s, f.y) + np.interp(s, f.s, f.k) * t + e, x[:, 1]])
    def zebra(f, s, a, b):
        for t in np.arange(a + .45, b - .3, .95):
            x, q = q4(f, s - 1.5, s + 1.5, t, t + .45)
            if not V.intersects(shapely.Polygon(x)): J["zebra"].append(q)
    for f, g in lanes:
        i = np.nonzero(np.diff(np.r_[0, f.cruza.astype(int), 0]))[0].reshape(-1, 2); J_ = []
        for a, b in i:
            if J_ and f.s[a] - J_[-1][1] < 7: J_[-1][1] = f.s[min(b, len(f.s)) - 1]
            else: J_.append([f.s[a], f.s[min(b, len(f.s)) - 1]])
        for a, b in J_:
            for s in (a - 2.4, b + 2.4):
                if 2 < s < f.s[-1] - 2: h = 5 if f is F else 1; zebra(f, s, float(np.interp(s, f.s, f.a)), float(np.interp(s, f.s, f.b))); e = 1 if s < a else -1; x, _ = q4(f, s - e * 2.4, s, (1 if s < a else -1) * (float(np.interp(s, f.s, f.b)) + .7), 0); J["sinal"].append(np.round([x[0][0], float(f.cota(*x[:1].T)[0]) - .1, x[0][1], *(-e * np.array([np.interp(s, f.s, f.T[:, 0]), np.interp(s, f.s, f.T[:, 1])]))], 2).tolist())
        for s in np.arange(5, f.s[-1] - 1, 5.):                # juntas da placa: transversais e a do meio
            a, b = float(np.interp(s, f.s, f.a)), float(np.interp(s, f.s, f.b)); b = min(b, float(np.interp(s, f.s, f.fora))) if f is F else b
            for t0, t1 in ([(a, b)] if f is not F or np.interp(s, f.s, f.dentro) < .3 else [(a, -float(np.interp(s, f.s, f.dentro))), (float(np.interp(s, f.s, f.dentro)), b)]):
                x, q = q4(f, s - .04, s + .04, t0 + .02, t1 - .02, .02)
                if not V.intersects(shapely.LineString(x[[0, 2]])): J["junta"].append(q)
                o = (t0 + t1) / 2; x, q = q4(f, s, min(s + 5, f.s[-1]), o - .04, o + .04, .02)
                if not V.intersects(shapely.LineString(x[[0, 1]])): J["junta"].append(q)
    for c in F.sc:
        for e in (-1, 1): s = c + e * 16.2; o = float(np.interp(s, F.s, F.fora)); zebra(F, s, -o, o)
    for s in np.arange(12, F.s[-1], 32.):                      # postes na beira do passeio, braço para a pista
        i = int(s / F.s[-1] * (len(F.s) - 1)); p = F.P[i] + F.N[i] * (F.tc[i] - 1.7)
        if not V.buffer(2).contains(shapely.Point(p)): J["poste"].append(np.round([p[0], float(F.y[i]) + .05 if i in F.ponte else float(chao(p[:1], p[1:])[0]), p[1], *(-F.N[i])], 2).tolist())
    g = F.ponte; J["guarda"] = [R2(np.c_[F.em(t)[g, 0], (F.y + F.k * t)[g], F.em(t)[g, 1]]) for t in (np.full(len(F.s), -5.05), np.full(len(F.s), 13.55), np.full(len(F.s), 8.3))]
    J["tab"] = R2(np.c_[F.em(4.25)[g, 0], F.y[g], F.em(4.25)[g, 1]])
    for i in g[4::9]:
        for t in (-3, 4.2, 11.4): p = F.P[i] + F.N[i] * t; J["pilar"].append(np.round([p[0], float(chao(p[:1], p[1:])[0]) - 4, p[1], float(F.y[i]) - .9], 2).tolist())
    for f, s, t, e in ((F, F.sc[0], 4.0, 1), (F, F.sc[2] + 4, -4.0, -1), (F, F.sc[3], 4.0, 1), (FO, float(FO.L.project(shapely.Point(-1742.7, 2046))), 2.6, -1), (F, 640., 1.9, 1), (F, 2560., -1.9, -1), (FN, float(FN.L.project(shapely.Point(196, -621))), -1.4, 1)):      # VLP: 21,9 m, parado na estação ou no corredor
        a = [np.r_[np.array([np.interp(s + o * e, f.s, f.P[:, 0]), np.interp(s + o * e, f.s, f.P[:, 1])]) + np.array([np.interp(s + o * e, f.s, f.N[:, 0]), np.interp(s + o * e, f.s, f.N[:, 1])]) * t, 0] for o in (-10.95, 0, 10.95)]
        for q in a: q[2] = f.cota([q[0]], [q[1]])[0]
        J["bus"].append(np.round(np.concatenate([[q[0], q[2], q[1]] for q in a]), 2).tolist())
    rel["m² concreto"] = round(sum(shapely.area(shapely.polygons(np.array(T))).sum() for T, *_ in obra)); rel["maior rampa %"] = round(100 * max(np.abs(np.diff(f.y) / np.diff(f.s)).max() for f, _ in lanes), 1); aplica.J = J
    return rel


if __name__ == "__main__":
    import copy, sys, time; t0 = time.time(); O = SAIDA.parent; meta = json.loads((O / "meta.json").read_text(encoding="utf-8")); H = (np.fromfile(O / "height.bin", "<u2").astype(np.float32) * meta["hscale"] + meta["hmin"]).reshape(meta["nz"], meta["nx"])
    zona = shapely.union_all([F.L, FO.L, FL.L, FN.L, CICLO] + [shapely.Point(p) for _, p, *_ in EST]).buffer(120); CH = meta["ch"]; c = {}
    for f in (O / "chunks").glob("*.json"):
        i, j = map(int, f.stem.split("_"))
        if zona.intersects(shapely.box(meta["gx0"] + i * CH, meta["gz0"] + j * CH, meta["gx0"] + i * CH + CH, meta["gz0"] + j * CH + CH)): c[f.stem] = json.loads(f.read_text(encoding="utf-8"))
    print(len(c), "quarteirões", aplica(c, H, meta), round(time.time() - t0, 1), "s"); J = aplica.J; n = lambda c: {k: (len(v.get("pi", [])), len(v.get("t", [])), len(v.get("b", []))) for k, v in c.items()}
    d = copy.deepcopy(c); aplica(d, H, meta); a, b = n(c), n(d); print("segunda aplicação:", {k: (a[k], b[k]) for k in a if a[k] != b[k]} or "igual")
    if "--grava" in sys.argv:
        for k, v in c.items(): (O / f"chunks/{k}.json").write_text(json.dumps(v, separators=(",", ":")), encoding="utf-8")
        SAIDA.write_text(json.dumps(J, ensure_ascii=False, separators=(",", ":")), encoding="utf-8"); print("gravado", {k: len(v) for k, v in J.items()})
