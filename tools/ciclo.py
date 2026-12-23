"""Ciclovias da cidade: fita contínua, de largura única, assentada no que houver embaixo (asfalto, calçada ou grama).
O traçado do mapa-base é emendado, desviado da pista, dos prédios e dos muros e só atravessa rua onde cruza (travessia pintada).
Nas ruas de PINTADA o Street View mostra ciclofaixa no asfalto: ela corre na borda da pista. Não muda altura nem colisão das ruas.
Saída por quarteirão, ck["ci"]: [largura, início em m, [xE,yE,zE,baseE, xD,yD,zD,baseD] por estação, 1 se for vermelha também na calçada]
uso avulso: python tools/ciclo.py --grava"""
import json, sys, numpy as np, shapely
from shapely.ops import substring
from common import ROOT, RAW, to_xz, geoms
import linhaverde

LARG, PASSO, FOLGA, DT = 2.5, 1.5, .85, .4                     # folga até a guia: a fila de postes fica a 0,45 m dela
T = np.arange(-23, 24) * DT
PINTADA = {"Avenida Manoel Borba Gato", "Estrada do Imperador", "Avenida Shishima Hifumi", "Avenida Nove de Julho", "Avenida Leonor de Almeida R. Souto"}
VERMELHA = {"Avenida Lineu de Moura"}                         # Street View: faixa de piso vermelho colada na guia, em cima da calçada
CARRO = lambda r: r[0] <= 8 or r[0] == 15
_len = lambda a: np.r_[0, np.cumsum(np.hypot(*np.diff(a, axis=0).T))]


def fonte():
    """traçado do mapa-base (sem ponte e túnel, que já têm tabuleiro) + vias.json"""
    V = json.loads((ROOT / "tools/vias.json").read_text(encoding="utf-8")); L = []; pon = []
    xz = lambda g: shapely.transform(g, lambda a: np.column_stack(to_xz(a[:, 0], a[:, 1])))
    L.append((linhaverde.CICLO, LARG))                         # Linha Verde: ao lado da pista medida no satélite
    for g, fl, nome in geoms(f"select geometry, road_flags, names.primary from '{RAW}/segments.parquet' where subtype='road' and class='cycleway'"):
        if nome == "Ciclovia Linha Verde": continue
        g = xz(g); fora = [f["between"] or [0, 1] for f in fl or [] if {"is_bridge", "is_tunnel"} & set(f["values"])]
        ini = 0.0; pon += [substring(g, a, b, normalized=True) for a, b in fora]
        for a, b in sorted(fora) + [[1, 1]]:
            if (a - ini) * g.length > .5: L.append((substring(g, ini, a, normalized=True), LARG))
            ini = max(ini, b)
    L += [(shapely.LineString(np.column_stack(to_xz(*np.array(v["linha"])[:, ::-1].T))), v["largura"]) for v in V if v.get("nova") == "cycleway"]
    fora = shapely.union_all([shapely.Point(*map(float, to_xz(v["sem_trilha"][1], v["sem_trilha"][0]))).buffer(25) for v in V if "sem_trilha" in v])
    return [(p, w) for g, w in L for p in getattr(g.difference(fora), "geoms", [g.difference(fora)]) if p.length > 1], pon


def emenda(L, vao=25, obst=None):
    """liga pontas soltas à ciclovia vizinha e junta os trechos em linhas longas; na bifurcação segue a mais reta"""
    G = [g for g, _ in L]; tr = shapely.STRtree(G); novo = []
    for i, g in enumerate(G):
        for e in (0, -1):
            p = shapely.Point(g.coords[e]); viz = [j for j in tr.query(p, predicate="dwithin", distance=vao) if j != i]
            if not viz: continue
            j = min(viz, key=lambda j: G[j].distance(p)); d = G[j].distance(p)
            if d < .05: continue
            q = G[j].interpolate(G[j].project(p)); l = shapely.LineString([p, q])
            a = np.array(g.coords); a = a if e else a[::-1]; u = a[-1] - a[-2]; v = np.array(q.coords[0]) - a[-1]
            if d > 6 and u @ v < 0 or obst is not None and len(obst.query(l, predicate="intersects")): continue   # voltaria para trás ou passaria por prédio
            novo.append((l, L[i][1]))
    out = []
    for w in {w for _, w in L}:
        U = shapely.set_precision(shapely.union_all([g for g, v in L + novo if v == w]), .05); U = shapely.node(U)
        E = [np.array(g.coords) for g in getattr(U, "geoms", [U]) if g.length > .05]; no = {}
        for i, a in enumerate(E):
            for e in (0, 1): no.setdefault(tuple(np.round(a[-e], 1)), []).append((i, e))
        par = {}
        for P in no.values():
            def dirc(x): a = E[x[0]] if not x[1] else E[x[0]][::-1]; l = shapely.LineString(a); q = np.array(l.interpolate(min(6, l.length)).coords[0]) - a[0]; return q / (np.hypot(*q) or 1)
            D = [dirc(x) for x in P]; c = sorted((float(D[i] @ D[j]), i, j) for i in range(len(P)) for j in range(i)); us = set()
            for v, i, j in c:
                if v < (.9 if len(P) == 2 else -.7) and not {i, j} & us: us |= {i, j}; par[P[i]] = P[j]; par[P[j]] = P[i]
        visto = set()
        for i in range(len(E)):
            if i in visto: continue
            x = (i, 0); v0 = {i}
            while x in par and par[x][0] not in v0: y = par[x]; v0.add(y[0]); x = (y[0], 1 - y[1])
            pts = []; 
            while True:
                visto.add(x[0]); a = E[x[0]] if not x[1] else E[x[0]][::-1]; pts.append(a if not pts else a[1:]); y = (x[0], 1 - x[1])
                if y not in par or par[y][0] in visto: break
                x = par[y]
            out.append((shapely.LineString(np.concatenate(pts)), w))
    return sorted(out, key=lambda g: -g[0].length)


def suave(a, s, eixo=0):                                       # gaussiana com as pontas presas
    k = np.arange(-int(3 * s), int(3 * s) + 1); g = np.exp(-k ** 2 / (2 * s * s)); g /= g.sum(); n = len(k) // 2
    if len(a) < 4: return a
    p = np.concatenate([2 * a[:1] - a[1:n + 1][::-1], a, 2 * a[-1:] - a[-n - 1:-1][::-1]]) if len(a) > n else np.pad(a, [(n, n)] + [(0, 0)] * (a.ndim - 1), mode="edge")
    r = np.apply_along_axis(lambda c: np.convolve(c, g, "valid"), 0, p); r[0], r[-1] = a[0], a[-1]
    return r


def normais(a): t = np.gradient(a, axis=0); t /= np.maximum(np.hypot(*t.T), 1e-6)[:, None]; return np.column_stack([t[:, 1], -t[:, 0]])


class Mapa:
    """obstáculos e superfícies perto das ciclovias"""
    def __init__(self, chunks, H, meta, perto):
        self.H, self.m, self.sai, self.topos = H, meta, [], []; tab = []; pon = []; via, foot, B, W, tri, ty, kept = [], [], [], [], [], [], []; shapely.prepare(perto)
        for ck in chunks.values():
            for r in ck.get("r", []):
                a = np.array(r[4], float).reshape(-1, 3)
                if len(a) < 2: continue
                l = shapely.LineString(a[:, [0, 2]])
                if not shapely.intersects(perto, l): continue
                if r[0] == 11:
                    if r[2] & 5:
                        tab.append((l, r, a))
                elif not r[2] & 1 or CARRO(r) and np.median(a[:, 1] - self.chao(a[:, 0], a[:, 2])) < 2.5: (via if CARRO(r) or r[0] == 16 else foot).append((l, r, a))
                elif CARRO(r): pon.append((l, r, a))
            for b in ck.get("b", []):
                p = np.array(b[5], float).reshape(-1, 2)
                if len(p) > 1: (B if b[0] < 8 else W).append(shapely.make_valid(shapely.Polygon(p)) if len(p) > 2 else shapely.LineString(p))
            for v, i in (("swv", "swi"), ("lv", "li"), ("mv", "mi"), ("pv", "pi")):
                if ck.get(i): tri.append(np.array(ck[v], float).reshape(-1, 3)[np.array(ck[i], int).reshape(-1, 3)])
            for f in ck.get("il", []): tri.append(np.array(f[1], float).reshape(-1, 3, 3))
        import passeio
        W += passeio.CERCAS; B += linhaverde.plataformas()
        self.via, self.foot, self.kept = via, foot, kept
        self.LV = np.array([l for l, *_ in via]); self.wv = np.array([r[1] / 2 for _, r, _ in via], float); self.TV = shapely.STRtree(self.LV)
        for l, r, a in tab:                                    # tabuleiro rente ao chão ou pedacinho colado na rua não é ponte: a fita passa direto por ele
            so = all(l is m or l.distance(m) > .5 for m, *_ in tab)
            fora = l.length < 60 and not r[2] & 4 and (a[:, 1] - self.chao(a[:, 0], a[:, 2])).max() < 1 or so and l.length < 18 and len(self.TV.query(l, predicate="dwithin", distance=6)) and shapely.distance(self.LV, l).min() < 6
            fora = fora or so and r[2] & 5 == 4 and l.length < 10
            if fora: r[2] |= 1 << 20; self.sai.append(l)
            else: kept.append(l); self.topos += [a[0], a[-1]]
        N = meta["names"]; self.rub = np.array([r[3] >= 0 and N[r[3]] in VERMELHA for _, r, _ in via]); self.pint = np.array([r[3] >= 0 and N[r[3]] in PINTADA for _, r, _ in via])
        self.TB = shapely.STRtree([b for b in B + W])
        tri = np.concatenate(tri); v = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]); tri = tri[np.hypot(v[:, 0], v[:, 2]) <= .5 * np.abs(v[:, 1])]      # calçada com mais de 50% é pano torto, não piso
        g = shapely.polygons(tri[:, :, [0, 2]]); k = shapely.intersects(perto, g); self.tri = tri[k]; self.TT = shapely.STRtree(g[k])
        S = []                                                 # trechos de pista e trilha no chão, com o talude: ax ay az bx by bz hw o rE0 yE0 rE1 yE1 rD0 yD0 rD1 yD1 carro
        for l, r, a in via + foot + pon:                       # ponte: vale onde o tabuleiro está rente ao chão (cabeceira)
            t = r[6] if len(r) > 6 and r[6] else None; n = len(a); q = np.zeros((n - 1, 22)); q[:, :3], q[:, 3:6], q[:, 6], q[:, 7] = a[:-1], a[1:], r[1] / 2, r[1] / 2; q[:, 16] = CARRO(r)
            if t: k = np.array(t[1:], float).reshape(n, 4); q[:, 7] = t[0]; q[:, 8:10], q[:, 10:12], q[:, 12:14], q[:, 14:16] = k[:-1, :2], k[1:, :2], k[:-1, 2:], k[1:, 2:]
            if CARRO(r):                                       # defensa posta por vias.json (256 esquerda, 512 direita) vale como barranco
                for b, c in ((256, 8), (512, 12)):
                    if r[2] & b: q[:, 17 + (c > 8)] = 2
            q[:, 21] = 2.5 if any(r is x[1] for x in pon) else 6; q[0, 19] = bool(r[2] & 8) and CARRO(r); q[-1, 20] = bool(r[2] & 16) and CARRO(r); S.append(q)
        self.S = S = np.concatenate(S); m = (S[:, :3] + S[:, 3:6]) / 2; dx, dz = S[:, 3] - S[:, 0], S[:, 5] - S[:, 2]; l = np.maximum(np.hypot(dx, dz), 1e-6)
        for sg, c in ((1, 17), (-1, 18)):                      # queda de mais de 1,2 m logo depois da calçada, sem talude: o jogo põe defensa
            o = (S[:, 7] + 1.5) * sg; S[:, c] = np.where((S[:, 16] > 0) & (S[:, 21] > 3) & (m[:, 1] - self.chao(m[:, 0] + dz / l * o, m[:, 2] - dx / l * o) > 1.2), 2, S[:, c])
        self.TS = shapely.STRtree(shapely.linestrings(self.S[:, [[0, 2], [3, 5]]])); self.A = self.S[(self.S[:, 16] > 0) & ((self.S[:, 8:16:2].max(1) > 1.5) | (self.S[:, 17:19].max(1) > 0))]; self.TA = shapely.STRtree(shapely.linestrings(self.A[:, [[0, 2], [3, 5]]]))

    def chao(self, x, z):
        m = self.m; fx, fz = (x - m["gx0"]) / m["cell"], (z - m["gz0"]) / m["cell"]; i, j = fx.astype(int), fz.astype(int); u, v = fx - i, fz - j; h = lambda a, b: self.H[np.minimum(j + b, m["nz"] - 1), np.minimum(i + a, m["nx"] - 1)]
        a, b, c, d = h(0, 0), h(1, 0), h(0, 1), h(1, 1); bi = (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v
        return np.maximum(bi, np.where(u + v < 1, a + (b - a) * u + (c - a) * v, d + (c - d) * (1 - u) + (b - d) * (1 - v)))   # o maior entre a malha desenhada e a altura do jogo

    def topo(self, x, z):
        """superfície visível mais alta em cada ponto, e se é asfalto"""
        P = shapely.points(x, z); g = self.chao(x, z); y = g.copy(); S = self.S
        i, k = self.TS.query(P, predicate="dwithin", distance=22); s = S[k]; dx, dz = s[:, 3] - s[:, 0], s[:, 5] - s[:, 2]; L2 = dx * dx + dz * dz + 1e-9
        t0 = ((x[i] - s[:, 0]) * dx + (z[i] - s[:, 2]) * dz) / L2; t = np.clip(t0, 0, 1); qx, qz = x[i] - s[:, 0] - dx * t, z[i] - s[:, 2] - dz * t
        d = np.hypot(qx, qz); yr = s[:, 1] + (s[:, 4] - s[:, 1]) * t; esq = qx * dz - qz * dx > 0
        lado = np.abs(t - t0) * np.sqrt(L2) < .05; perto = d < s[:, 7] + .02; tem = np.zeros(len(x), bool); tem[i[lado & perto]] = True
        vale = lado | ~tem[i]                                   # a ponta arredondada de um trecho só conta onde não há trecho de frente (na ladeira dava degraus)
        dentro = (d < s[:, 6] + .02) & (yr < g[i] + s[:, 21]) & vale; pista = np.zeros(len(x), bool); pista[i[dentro & (s[:, 16] > 0)]] = True
        yp = np.full(len(x), -9e9); np.maximum.at(yp, i[dentro], yr[dentro])
        dy = s[:, 4] - s[:, 1]; Ls = np.sqrt(L2); fora = np.abs(t - t0) * Ls; g_ = np.where(t0 < 0, dy, -dy) / Ls; disco = (fora > 0) & (d < s[:, 6]) & (np.where(t0 < 0, s[:, 19], s[:, 20]) > 0) & (yr < g[i] + s[:, 21])
        np.maximum.at(yp, i[disco], (yr + np.minimum(0, -fora * g_) - .03 - np.abs(g_) * .3)[disco])   # disco de asfalto na ponta da pista (world.js)
        r = np.where(esq, s[:, 8] + (s[:, 10] - s[:, 8]) * t, s[:, 12] + (s[:, 14] - s[:, 12]) * t); pe = np.where(esq, s[:, 9] + (s[:, 11] - s[:, 9]) * t, s[:, 13] + (s[:, 15] - s[:, 13]) * t)
        o = s[:, 7]; ab = yr + np.where(o > s[:, 6] + .1, .15, 0); tal = (r > 0) & vale & ~dentro & (d < o + r) & ~pista[i]
        np.maximum.at(yp, i[tal], np.where(d < o, ab - .04, ab + (pe - ab) * np.clip((d - o) / np.maximum(r, .1), 0, 1))[tal])
        i, k = self.TT.query(P, predicate="intersects"); q = self.tri[k]; a, b, c = q[:, 0], q[:, 1], q[:, 2]
        D = (b[:, 2] - c[:, 2]) * (a[:, 0] - c[:, 0]) + (c[:, 0] - b[:, 0]) * (a[:, 2] - c[:, 2]); D = np.where(np.abs(D) < 1e-6, 1e-6, D)
        l0 = np.clip(((b[:, 2] - c[:, 2]) * (x[i] - c[:, 0]) + (c[:, 0] - b[:, 0]) * (z[i] - c[:, 2])) / D, 0, 1); l1 = np.clip(((c[:, 2] - a[:, 2]) * (x[i] - c[:, 0]) + (a[:, 0] - c[:, 0]) * (z[i] - c[:, 2])) / D, 0, 1 - l0)
        yt = l0 * a[:, 1] + l1 * b[:, 1] + (1 - l0 - l1) * c[:, 1]; ok = (yt < np.maximum(yp, g)[i] + 1.5) | shapely.intersects_xy(linhaverde.TABULEIRO, x[i], z[i])        # calçada de viaduto por cima não conta
        np.maximum.at(yp, i[ok], yt[ok])
        return np.where(pista, np.maximum(yp, -9e8), np.maximum(y, yp)), pista, g

    def custo(self, P, n, w, pinta):
        """P: estações; n: normais; devolve custo por estação e deslocamento"""
        M, K = len(P), len(T); Q = (P[:, None] + n[:, None] * T[None, :, None]).reshape(-1, 2); pt = shapely.points(Q); h = w / 2
        c = np.tile(.04 * T ** 2, (M, 1)).ravel()
        i, k = self.TV.query(pt, predicate="dwithin", distance=12); d = shapely.distance(pt[i], self.LV[k]) - self.wv[k]; e = d < h + FOLGA; i, k, d = i[e], k[e], d[e]
        faixa = pinta[i // K] & self.pint[k]; boa = faixa & (d < -h - .15) & (d > -h - .9)
        r = np.zeros(len(pt)); np.maximum.at(r, i, np.where(faixa, np.where(boa, 0, 4), np.where(d < h + .25, 4 + np.clip(-d, 0, 3) * .5, .8))); c += r
        z = self.rub[k] & (d > h - .05) & (d < h + .5); z[z] = len(self.TT.query(pt[i[z]], predicate="intersects")[0]) and np.isin(np.arange(z.sum()), self.TT.query(pt[i[z]], predicate="intersects")[0]); c[np.unique(i[z])] -= 5   # na calçada, encostada na guia
        f = np.zeros(len(pt), bool); f[i[boa]] = True; c += np.where(np.repeat(pinta, K) & ~f, 3, 0)
        # rua em barranco: a defensa fica na borda de fora da calçada; a ciclovia cabe entre a guia e ela, não no talude
        i, k = self.TA.query(pt, predicate="dwithin", distance=16); s = self.A[k]; X, Z = Q[i].T; dx, dz = s[:, 3] - s[:, 0], s[:, 5] - s[:, 2]; L2 = dx * dx + dz * dz + 1e-9
        t0 = ((X - s[:, 0]) * dx + (Z - s[:, 2]) * dz) / L2; esq = (X - s[:, 0]) * dz - (Z - s[:, 2]) * dx > 0; d = np.abs((X - s[:, 0]) * dz - (Z - s[:, 2]) * dx) / np.sqrt(L2) - s[:, 6]
        sai = np.where(esq, s[:, [8, 10, 17]].max(1), s[:, [12, 14, 18]].max(1)); cal = s[:, 7] - s[:, 6]; ok = (t0 > -.05) & (t0 < 1.05) & (sai > 1.5) & (d > 0)
        dentro = ok & (d >= h + .05) & (d <= np.maximum(cal - .45 - h, h + .5)) & (cal > 2.5); fora = ok & ~dentro & (d > h) & (d < cal + sai + h); z = np.zeros(len(pt)); z[i[fora]] = 2.5; c += z; m = np.zeros(len(pt), bool); m[i[dentro]] = True; c -= np.where(m & (r == .8), .8, 0)
        i, _ = self.TB.query(pt, predicate="dwithin", distance=h + .7); f[:] = False; f[i] = True; c += 2.5 * f      # folga até a parede, onde couber
        i, _ = self.TB.query(pt, predicate="dwithin", distance=h + .2); b = np.zeros(len(pt), bool); b[i] = True
        return (c + 60 * b).reshape(M, K), b.reshape(M, K)


def desvia(g, w, mp, preso):
    """posição lateral que evita pista, prédio e muro com o menor desvio e sem zigue-zague (programação dinâmica)"""
    n = max(4, int(round(g.length / PASSO)) + 1); P = np.array([p.coords[0] for p in shapely.line_interpolate_point(g, np.linspace(0, g.length, n))]); P = suave(P, 2.5); N = normais(suave(P, 6.0))
    i, k = mp.TV.query(shapely.points(P), predicate="dwithin", distance=9); pinta = np.zeros(n, bool); pinta[i[mp.pint[k]]] = True
    pinta = np.convolve(np.pad(pinta, 4), np.ones(9), "valid") > 4
    C, b = mp.custo(P, N, w, pinta); lig = np.abs(T) > .01
    for e in (0, n - 1):
        if any(q.distance(shapely.Point(P[e])) < 3 for q in preso): C[max(0, e - 3):e + 4][:, lig] += 500   # emenda com o tabuleiro
    D = 6 * (T[:, None] - T[None]) ** 2 + .6 * np.abs(T[:, None] - T[None]); A = C[0]; volta = []
    for c in C[1:]: M = A[None] + D; j = M.argmin(1); volta.append(j); A = M[np.arange(len(T)), j] + c
    s = [int(A.argmin())]
    for j in volta[::-1]: s.append(int(j[s[-1]]))
    s = np.array(s[::-1]); t = suave(suave(T[s], 5.0), 5.0); t[0], t[-1] = t[1] if n > 2 else t[0], t[-2] if n > 2 else t[-1]
    return P + N * t[:, None], C[np.arange(n), s] >= 60


def puxa(a, e, q):
    """leva a ponta e (0 ou -1) até q, repartindo o desvio pelos últimos metros"""
    m = min(len(a) - 1, 14); f = (1 + np.cos(np.pi * np.arange(m + 1) / m)) / 2; a = a.copy(); d = np.asarray(q) - a[e]
    if e: a[-m - 1:] += f[::-1, None] * d
    else: a[:m + 1] += f[:, None] * d
    return a


def religa(R, L, topos):
    """o desvio lateral separa o ramal da ciclovia onde ele encostava, e a fita do tabuleiro da ponte: encosta de novo"""
    G = [g for g, _ in L]; tr = shapely.STRtree(G); lig = []
    for i, g in enumerate(G):
        for e in (0, -1):
            p = shapely.Point(g.coords[e]); v = [j for j in tr.query(p, predicate="dwithin", distance=.3) if j != i]
            if v: lig.append((i, e, min(v)))
    R = [list(r) for r in R]
    for i, e, j in lig:
        l = shapely.LineString(R[j][0]); p = shapely.Point(R[i][0][e])
        if .05 < l.distance(p) < 20: R[i][0] = puxa(R[i][0], e, l.interpolate(l.project(p)).coords[0])
    return encaixa(R, topos)


def encaixa(R, topos):
    """cada ponta de tabuleiro recebe a ponta de fita mais próxima (até 6 m)"""
    R = [list(r) for r in R]; pt = [(np.hypot(*(R[i][0][e] - [q[0], q[2]])), i, e, k) for i in range(len(R)) for e in (0, -1) for k, q in enumerate(topos)]; us = set()
    for d, i, e, k in sorted(x for x in pt if x[0] < 6):
        if k in us or (i, e) in us: continue
        us |= {k, (i, e)}; R[i][0] = puxa(R[i][0], e, topos[k][[0, 2]])
    return [tuple(r) for r in R]


def dobra(a):
    """linha que volta rente a si mesma vira duas (a menor some em une)"""
    p = shapely.points(a); i, j = shapely.STRtree(p).query(p, predicate="dwithin", distance=LARG + 1.2); t = -normais(suave(a, 2.0)); k = ((j - i) * PASSO > 15) & (np.abs((t[i] * t[j]).sum(1)) > .7); i, j = i[k], j[k]
    if not len(i): return [a]
    k = np.argmin(j - i); m = (i[k] + j[k]) // 2
    return [x for b in (a[:m + 1], a[m:]) if len(b) > 3 for x in dobra(b)]


def apara(R, mp):
    """ponta solta no meio do asfalto volta até a guia (menos nas ciclofaixas pintadas)"""
    tr = shapely.STRtree([shapely.LineString(a) for a, _ in R]); out = []
    for a, w in R:
        _, pis, _ = mp.topo(a[:, 0], a[:, 1]); j, k = mp.TV.query(shapely.points(a), predicate="dwithin", distance=6); pis[j[mp.pint[k]]] = False; lim = [0, len(a)]
        for e in (0, 1):
            p = shapely.Point(a[-e])
            if len(tr.query(p, predicate="dwithin", distance=.5)) > 1 or any(np.hypot(q[0] - p.x, q[2] - p.y) < 2 for q in mp.topos): continue
            n = (int(np.argmin(pis[::-1] if e else pis)) or len(a)) if pis[-e] else 0
            if n * PASSO < 120: lim[e] = len(a) - n if e else n
        if lim[1] - lim[0] > 4: out.append((a[lim[0]:lim[1]], w))
    return out


def une(R):
    """uma ciclovia não passa por cima da outra: a menor para na borda da maior; paralela colada some"""
    fim, buf = [], []
    for a, w in R:
        g = shapely.LineString(a); tr = shapely.STRtree([b for b, _ in buf]) if buf else None; k = tr.query(g, predicate="intersects") if buf else []
        if len(k):
            L = shapely.union_all([buf[j][1] for j in k]); perto = g.intersection(L.buffer(LARG + 1.2)); C = shapely.union_all([shapely.Point(c) for l in getattr(L, "geoms", [L]) for c in (l.coords[0], l.coords[-1])]); g = g.difference(shapely.union_all([p for p in getattr(perto, "geoms", [perto]) if p.length > 14] or [shapely.Point(9e9, 9e9)]).buffer(.05)).difference(L.buffer(LARG / 2).difference(C.buffer(LARG)))       # na quina (ponta da maior) vai até o eixo
        ps = [p for p in getattr(g, "geoms", [g]) if p.length > (8 if len(k) else 3)]
        for p in ps:
            if len(k):                                          # ponta aberta pelo corte do paralelo volta a encostar na maior
                c = np.array(p.coords)
                for e in (0, -1):
                    q = shapely.Point(c[e]); d = L.distance(q)
                    if LARG / 2 + .1 < d < LARG + 1.8: o = np.array(L.interpolate(L.project(q)).coords[0]); v = o if C.distance(shapely.Point(o)) < .1 else c[e] + (o - c[e]) * (d - LARG / 2 + .5) / d; c = np.vstack([v, c]) if e == 0 else np.vstack([c, v])
                    elif d < LARG / 2 + .1 and len(c) > 1:          # encontro enviesado: a ponta reta deixaria uma cunha aberta
                        u = c[e] - c[1 if e == 0 else -2]; u /= np.hypot(*u) or 1; m = L.project(q); a, b = (np.array(L.interpolate(m + o).coords[0]) for o in (-.5, .5)); v = (b - a) / (np.hypot(*(b - a)) or 1); co = abs(u @ v)
                        if co > .25: v = c[e] + u * min(3, LARG / 2 * co / max(.1, (1 - co * co) ** .5)); c = np.vstack([v, c]) if e == 0 else np.vstack([c, v])
                p = shapely.LineString(c)
            fim.append((p, w)); buf.append((p.buffer(LARG + 1.2), p))
    return fim


def assenta(g, w, mp):
    """estações com a borda esquerda e a direita na superfície; degrau de guia vira rampa curta"""
    n = max(2, int(np.ceil(g.length / 1.0)) + 1); s = np.linspace(0, g.length, n); P = np.array([p.coords[0] for p in shapely.line_interpolate_point(g, s)]); N = normais(P); U = np.r_[np.array([-.5, -.25, 0, .25, .5]) * w, -w / 2 - .7, w / 2 + .7]
    Q = P[:, None] - N[:, None] * U[None, :, None]; y, pista, ch = (v.reshape(n, 7) for v in mp.topo(Q[:, :, 0].ravel(), Q[:, :, 1].ravel())); pe = np.minimum(y[:, 5:], y[:, [0, 4]]); y, pista = y[:, :5], pista[:, :5]
    e, d = y[:, 0], y[:, 4]; reta = e[:, None] + (d - e)[:, None] * np.linspace(0, 1, 5); f = np.maximum(0, (y - reta).max(1)); q = f > .06; m = y.max(1); E, D = np.where(q, m, e + f), np.where(q, m, d + f)      # meio na calçada, meio na grama: plana no nível da calçada (inclinar erguia a borda até 40 cm)
    y = np.where(pista[:, 2:3] & ~pista, np.minimum(y, np.where(pista, y, -1e9).max(1)[:, None] + .2), y)       # no meio da pista o barranco vizinho não levanta a travessia
    p = pista.sum(1) % 5 > 0; m = y.max(1); E, D = np.where(p, m, E), np.where(p, m, D); lim = .12 * w; E, D = np.maximum(E, D - lim), np.maximum(D, E - lim)       # meia guia: plana no nível de cima; encosta: caimento de até 12%
    k = min(n, 40); h = g.length / (n - 1); rua = pista.any(1); base = y.max(1)
    r = np.nonzero(rua)[0]
    for a, b in zip(r[:-1], r[1:]):                             # canteiro estreito entre duas pistas: passa reto, sem descer ao fundo
        if 1 < b - a <= 14 / h and abs(base[b] - base[a]) < .2 * h * (b - a): v = np.linspace(base[a], base[b], b - a + 1)[1:-1]; E[a + 1:b] = np.maximum(E[a + 1:b], v); D[a + 1:b] = np.maximum(D[a + 1:b], v)
    for e in (0, n - 1):
        for q in mp.topos:
            if np.hypot(q[0] - P[e, 0], q[2] - P[e, 1]) < 2.5 and abs(q[1] - base[e]) < 9: a = np.arange(n) * h; a = np.maximum(np.where(rua, y.max(1), -1e9), q[1] - .15 * np.abs(a - a[e])); E[:] = np.maximum(E, np.where(rua, E, a)); D[:] = np.maximum(D, np.where(rua, D, a))   # encosta na altura do tabuleiro, em rampa de 15%
    for V in (E, D):   # nunca abaixo da superfície; sobe antes do degrau, sem ondinhas
        b = V.copy()
        for inc, mais in ((.1, .5), (.25, 99)):                 # degrau pequeno: rampa longa; barranco: 25%
            o = V.copy()
            for j in range(1, k): V[j:] = np.maximum(V[j:], o[:-j] - inc * h * j); V[:-j] = np.maximum(V[:-j], o[j:] - inc * h * j)
            V[:] = np.minimum(V, b + mais)
        V[:] = np.maximum(V, suave(V, 6.0)); teto = np.where(pista.sum(1) >= 3, b, 1e9); u = teto.copy()      # sobre o asfalto fica rente a ele; perto dele desce em rampa de 25%
        for j in range(1, k): teto[j:] = np.minimum(teto[j:], u[:-j] + .25 * h * j); teto[:-j] = np.minimum(teto[:-j], u[j:] + .25 * h * j)
        V[:] = np.maximum(b, np.minimum(V, teto))
    return s, np.column_stack([Q[:, 0, 0], E + .03, Q[:, 0, 1], np.minimum(pe[:, 0], E), Q[:, 4, 0], D + .03, Q[:, 4, 1], np.minimum(pe[:, 1], D)]), pista[:, 2]


def aplica(chunks, H, meta):
    L, pon = fonte(); mp = Mapa(chunks, H, meta, shapely.union_all([g.buffer(40) for g, _ in L])); area = shapely.union_all([shapely.box(meta["gx0"] + i * meta["ch"], meta["gz0"] + j * meta["ch"], meta["gx0"] + (i + 1) * meta["ch"], meta["gz0"] + (j + 1) * meta["ch"]) for i, j in (map(int, k.split("_")) for k, c in chunks.items() if c.get("r"))])
    L += [(g, LARG) for g in pon if any(l.distance(g.centroid) < 2 for l in mp.sai)]
    L = [(p, w) for g, w in L for p in getattr(g.intersection(area), "geoms", [g.intersection(area)]) if p.length > 1]
    L = emenda(L, obst=mp.TB); R = []; ruim = 0
    if mp.kept: tab = shapely.union_all([l.buffer(1.3, cap_style="flat") for l in mp.kept]); L = [(p, w) for g, w in L for p in getattr(g.difference(tab), "geoms", [g.difference(tab)]) if p.length > 3]
    for g, w in L:
        a, b = desvia(g, w, mp, mp.kept); ruim += int(b.sum()); R.append((a, w))
    R = apara([(b, w) for a, w in religa(R, L, mp.topos) for b in dobra(a)], mp)
    R = une(R); R = [(shapely.LineString(a), w) for a, w in encaixa([(np.array(g.coords), w) for g, w in R], mp.topos)]; X = shapely.STRtree([g for g, _ in R])
    def morre(g):                                              # ramal curto que só entra na pista e acaba ali
        c = np.array([p.coords[0] for p in shapely.line_interpolate_point(g, np.linspace(0, 1, 20), normalized=True)]); livre = [len(X.query(shapely.Point(c[e]), predicate="dwithin", distance=2)) < 2 for e in (0, -1)]
        return g.length < 25 and any(livre) and mp.topo(c[:, 0], c[:, 1])[1].mean() > .4
    R = [(g, w) for g, w in R if not morre(g) and (g.length > 15 or len(X.query(g, predicate="dwithin", distance=2)) > 1 or any(g.distance(shapely.Point(q[0], q[2])) < 2 for q in mp.topos))];     # retalho isolado não é ciclovia
    n = 0; rel = dict(km=0., asfalto=0., fitas=len(R), alto=0, parede=ruim); CH, GX, GZ = meta["ch"], meta["gx0"], meta["gz0"]
    for ck in chunks.values():
        ck.pop("ci", None)
        if ck.get("r"): ck["r"] = [r for r in ck["r"] if r[0] != 11 or r[2] & 5 and not r[2] >> 20]
    for g, w in R:
        s, q, asf = assenta(g, w, mp); rel["km"] += g.length / 1e3; rel["asfalto"] += asf.mean() * g.length / 1e3; rel["alto"] += int((q[:, 1] - q[:, 3] > .6).sum())
        c = (q[:, [0, 2]] + q[:, [4, 6]]) / 2; k = np.floor(((c[1:] + c[:-1]) / 2 - [GX, GZ]) / CH).astype(int); j = np.r_[0, np.nonzero(np.any(np.diff(k, axis=0), axis=1))[0] + 1, len(k)]
        for a, b in zip(j[:-1], j[1:]):
            ck = chunks.get(f"{k[a][0]}_{k[a][1]}")
            i, v = mp.TV.query(shapely.points(c[a:b + 1]), predicate="dwithin", distance=9); rub = len(np.unique(i[mp.rub[v]])) > .5 * (b + 1 - a)
            if ck is not None: ck.setdefault("ci", []).append([w, round(float(s[a]), 1), np.round(q[a:b + 1], 2).ravel().tolist()] + [1] * bool(rub))
    F = shapely.STRtree([g.buffer(w / 2 + .5) for g, w in R]); rel["arvores"] = 0
    for ck in chunks.values():
        if ck.get("t"):
            t = np.array(ck["t"], float).reshape(-1, 5); m = np.ones(len(t), bool); m[F.query(shapely.points(t[:, 0], t[:, 2]), predicate="intersects")[0]] = False
            if not m.all(): rel["arvores"] += int((~m).sum()); ck["t"] = t[m].ravel().tolist()
    rel["placas"] = 0; X = shapely.STRtree([g for g, _ in R])                         # placa de rua ou de trânsito em cima da ciclovia vai para a beira
    for ck in chunks.values():
        for q in ck.get("sg", []):
            if not 1 <= q[6] <= 4: continue
            p = shapely.Point(q[0], q[2]); k = X.query(p, predicate="dwithin", distance=LARG / 2 + .2)
            if not len(k): continue
            g, w = R[min(k, key=lambda k: R[k][0].distance(p))]; m = g.project(p); a, b = (np.array(g.interpolate(max(0, m + o)).coords[0]) for o in (-1, 1)); u = (b - a) / (np.hypot(*(b - a)) or 1); c = np.array(g.interpolate(m).coords[0])
            v = [c + np.array([u[1], -u[0]]) * o * (w / 2 + .5) for o in (1, -1)]; nota = [2 * bool(mp.topo(v[i][:1], v[i][1:])[1][0]) + 2 * len(X.query(shapely.Point(v[i]), predicate="dwithin", distance=LARG / 2 + .1)) + .1 * np.hypot(*(v[i] - [q[0], q[2]])) for i in (0, 1)]; v = v[int(np.argmin(nota))]
            dy = mp.chao(v[:1], v[1:])[0] - mp.chao(np.array([q[0]]), np.array([q[2]]))[0]; q[0], q[1], q[2] = round(float(v[0]), 2), round(q[1] + float(dy), 2), round(float(v[1]), 2); rel["placas"] += 1
    return {k: round(v, 1) for k, v in rel.items()}


if __name__ == "__main__":
    a = emenda([(shapely.LineString([(0, 0), (50, 0)]), 2.5), (shapely.LineString([(60, 0), (100, 0)]), 2.5), (shapely.LineString([(80, 0), (80, 40)]), 2.5)]); assert [round(g.length) for g, _ in a] == [100, 40], [g.wkt for g, _ in a]
    u = une([(np.array([[0, 0], [100, 0.]]), 2.5), (np.array([[80, 0], [80, 40.]]), 2.5), (np.array([[0, 1.], [60, 1.]]), 2.5)]); assert len(u) == 2 and abs(u[1][0].length - 38.75) < .01, [g.wkt for g, _ in u]
    a = np.array([[x, 0.] for x in range(0, 60, 2)] + [[60, 1.5]] + [[x, 3.] for x in range(58, 0, -2)]); assert len(dobra(a)) == 2 and len(dobra(a[:25])) == 1
    a = religa([(np.array([[0, 2.], [50, 2], [100, 2]]), 2.5), (np.array([[50, 40.], [50, 20], [50, 5]]), 2.5)], [(shapely.LineString([(0, 0), (100, 0)]), 2.5), (shapely.LineString([(50, 40), (50, 0)]), 2.5)], []); assert np.allclose(a[1][0][-1], [50, 2])
    print("ok")
    if "--grava" in sys.argv or "--mede" in sys.argv:
        import time; t0 = time.time(); O = ROOT / "web/data"; meta = json.loads((O / "meta.json").read_text(encoding="utf-8")); H = (np.fromfile(O / "height.bin", "<u2").astype(np.float32) * meta["hscale"] + meta["hmin"]).reshape(meta["nz"], meta["nx"])
        S = {f.stem: f.read_text(encoding="utf-8") for f in (O / "chunks").glob("*.json")}; C = {k: json.loads(v) for k, v in S.items()}; print("lido", round(time.time() - t0))
        print(aplica(C, H, meta), round(time.time() - t0), "s"); n = 0
        if "--grava" in sys.argv:
            for k, c in C.items():
                v = json.dumps(c, separators=(",", ":"))
                if v != S[k]: (O / "chunks" / f"{k}.json").write_text(v, encoding="utf-8"); n += 1
            print("quarteirões gravados", n)
