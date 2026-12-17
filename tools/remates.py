# remates sobre os registros prontos dos chunks (usado no fim do build; sozinho: remates.py web/data [--grava])
import numpy as np, shapely
def _q(r): return np.array(r[4], float).reshape(-1, 3)
def _cota(q, P):
    """cota do eixo q no ponto de P mais próximo"""
    L = shapely.LineString(q[:, [0, 2]]); s = np.r_[0, np.cumsum(np.hypot(*np.diff(q[:, [0, 2]], axis=0).T))]
    return np.interp(shapely.line_locate_point(L, P), s, q[:, 1])
def _pistas(cks, cap="round", ponte=False):
    R = [(k, r, _q(r)) for k, c in cks.items() for r in c.get("r", []) if r[0] <= 8 and (ponte or not r[2] & 1) and len(r[4]) >= 6]
    return R, np.array([shapely.LineString(q[:, [0, 2]]).buffer(r[1] / 2, cap_style=cap) for _, r, q in R], dtype=object)

def trilhos(cks):
    """linha antiga que virou rua: tira o trilho onde ele corre por cima do asfalto (a passagem de nível no mesmo nível fica)"""
    R, B = _pistas(cks, "flat"); T = shapely.STRtree(B); n = 0
    for c in cks.values():
        out = []
        for r in c.get("r", []):
            if r[0] != 16 or r[2] & 1 or len(r[4]) < 6: out.append(r); continue
            q = _q(r); L = shapely.LineString(q[:, [0, 2]]); cut = []
            for j in T.query(L, predicate="intersects"):
                I = L.intersection(B[j])
                if I.length < 0.5: continue
                P = I.interpolate(0.5, normalized=True) if I.geom_type == "LineString" else I.centroid
                dy = abs(float(_cota(q, P)) - float(_cota(R[j][2], P)))
                if dy < 2.5 and (dy > 0.3 or I.length > 2.2 * R[j][1][1]): cut.append(B[j])
            if not cut: out.append(r); continue
            n += 1; D = L.difference(shapely.union_all(cut))
            for g in getattr(D, "geoms", [D]):
                if g.is_empty or g.length < 25 and L.length > g.length + 1: continue
                a = np.array(g.coords); y = _cota(q, shapely.points(a))
                out.append([r[0], r[1], r[2], r[3], [v for p, h in zip(a, y) for v in (round(float(p[0]), 1), round(float(h), 2), round(float(p[1]), 1))]])
        if "r" in c: c["r"] = out
    return n

def fendas(cks):
    """entalhe em V no talude: alcance que some em 1 a 3 pontos entre vizinhos de 3 m ou mais (inclusive na emenda de registros) é interpolado"""
    R, B = _pistas(cks, "flat"); T = shapely.STRtree(B); n = 0; E = {}
    W = [(r, q, np.array(r[6][1:], float).reshape(-1, 4), r[6][0]) for _, r, q in R if len(r) > 6 and r[6]]
    nor = []
    for r, q, t, o in W:
        d = np.gradient(q[:, [0, 2]], axis=0); d /= np.maximum(np.hypot(*d.T), 1e-6)[:, None]; nl = np.c_[d[:, 1], -d[:, 0]]; nor.append(nl)
        for j in (0, -1):
            for k, s in ((0, 1), (1, -1)): E.setdefault((round(q[j, 0]), round(q[j, 2])), []).append((t, j, k, nl[j] * s, q[j, 1]))
    for (r, q, t, o), nl in zip(W, nor):
        m = len(q); mud = False; P0 = shapely.LineString(q[:, [0, 2]])
        for k, s in ((0, 1), (1, -1)):
            v = t[:, 2 * k].copy(); f = t[:, 2 * k + 1].copy()
            def viz(j):                                             # ponta do registro vizinho que continua deste lado
                for u, jj, kk, nn, y in E.get((round(q[j, 0]), round(q[j, 2])), []):
                    if u is not t and nn @ (nl[j] * s) > 0.7 and abs(y - q[j, 1]) < 0.5: return u[jj, 2 * kk], u[jj, 2 * kk + 1] - y
                return None
            V = np.r_[0, v, 0]; D = np.r_[0, f - q[:, 1], 0]
            for j, i in ((0, 0), (-1, -1)):
                w = viz(j)
                if w: V[i], D[i] = w
            j = 1
            while j <= m:
                if not 0 <= V[j] < 0.5 * V[j - 1]: j += 1; continue
                e = j
                while e <= m and 0 <= V[e] < 0.5 * V[j - 1]: e += 1
                if e <= m + 1 and e - j <= 3 and min(V[j - 1], V[e]) >= 3 and V[j:e].max() < 0.5 * min(V[j - 1], V[e]):
                    x = (np.arange(j, e) - j + 1) / (e - j + 1); a = V[j - 1] + (V[e] - V[j - 1]) * x; b = D[j - 1] + (D[e] - D[j - 1]) * x
                    i = np.arange(j, e) - 1; ft = q[i][:, [0, 2]] + nl[i] * s * (o + a)[:, None]
                    ln = shapely.linestrings(np.stack([q[i][:, [0, 2]] + nl[i] * s * (o + 0.3), ft], 1))
                    if not any(R[h][1] is not r and not B[h].contains(shapely.Point(ln[z].coords[0])) for z, h in zip(*T.query(ln, predicate="intersects"))):
                        t[i, 2 * k] = a; t[i, 2 * k + 1] = q[i, 1] + b; mud = True; n += 1
                j = e
        if mud: r[6] = [o] + [round(float(x), 1) for x in t.ravel()]
    return n

def trilhas(cks):
    """trilha de viaduto desenhada dentro da pista dele: sai (a calçada do tabuleiro é outra)"""
    R, B = _pistas(cks, "flat", True); T = shapely.STRtree(B); n = 0
    for c in cks.values():
        out = []
        for r in c.get("r", []):
            if not r[2] & 1 or not 9 <= r[0] <= 14 or len(r[4]) < 6: out.append(r); continue
            q = _q(r); L = shapely.LineString(q[:, [0, 2]]); cut = []
            for j in T.query(L, predicate="intersects"):
                P = L.intersection(B[j]).centroid
                if not P.is_empty and abs(float(_cota(q, P)) - float(_cota(R[j][2], P))) < 1: cut.append(B[j])
            D = L.difference(shapely.union_all(cut)) if cut else L
            if not cut or L.length - D.length < 1: out.append(r); continue
            n += 1
            for g in getattr(D, "geoms", [D]):
                if g.length < 12: continue
                a = np.array(g.coords); y = _cota(q, shapely.points(a))
                out.append([*r[:4], [v for p, h in zip(a, y) for v in (round(float(p[0]), 1), round(float(h), 2), round(float(p[1]), 1))]])
        if "r" in c: c["r"] = out
    return n

def encostas(cks, chao):
    """borda de aterro sem talude (ou em pé demais) na continuação de um talude: ponta de registro, bifurcação, calçada ao pé.
    Estende 1:1,5 até o terreno; para na pista mais baixa. Trilha que fica debaixo do talude novo é cortada."""
    R, B = _pistas(cks, "flat", True); T = shapely.STRtree(B); n = 0; pe = {}; novo = []
    I = shapely.STRtree([shapely.Polygon(np.array(f[1]).reshape(-1, 3)[i:i + 3, [0, 2]]) for c in cks.values() for f in c.get("il", []) for i in range(0, len(f[1]) // 3, 3)])
    for j, (_, r, q) in enumerate(R):
        for a in (0, -1): pe.setdefault((round(q[a, 0]), round(q[a, 2])), set()).add(j)
    W = []; E = {}
    for j, (_, r, q) in enumerate(R):
        if len(r) < 7 or not r[6] or r[2] & 1: continue
        d = np.gradient(q[:, [0, 2]], axis=0); d /= np.maximum(np.hypot(*d.T), 1e-6)[:, None]; nl = np.c_[d[:, 1], -d[:, 0]]; t = np.array(r[6][1:], float).reshape(-1, 4); o = r[6][0]
        for k, s in ((0, 1), (1, -1)):
            N = nl * s; w = [j, k, N, t, q, r, t[:, 2 * k].copy()]; W.append(w)
            for a in (0, -1): E.setdefault((round(q[a, 0]), round(q[a, 2])), []).append((w, a))
    def alarga(w, i):
        """alcance novo no ponto i, ou None"""
        j, k, N, t, q, r, _ = w; o = r[6][0]; y = q[i, 1]; p = q[i, [0, 2]]; a0 = t[i, 2 * k]
        if a0 < 0: return None
        e = p + N[i] * (o + 0.3); f = p + N[i] * (o + 1.5); drop = y - float(chao(f[0], f[1]))
        if drop < 1.5 or a0 >= 0.7 * drop: return None
        if len(I.query(shapely.Point(e), predicate="dwithin", distance=0.3)): return None
        junto = pe.get((round(p[0]), round(p[1])), set()) if i in (0, len(q) - 1) else set(); fora = {j} | junto
        for h in T.query(shapely.Point(p + N[i] * o), predicate="intersects"):
            if h in fora: continue
            if abs(float(_cota(R[h][2], shapely.Point(e))) - y) < 1.5:
                if shapely.Point(e).distance(B[h].exterior) > 1: return None   # a borda é da outra pista: o talude nasce nela
                fora.add(h)
        a = 1.5 * drop
        for _ in range(4):
            g = p + N[i] * (o + a); yt = float(chao(g[0], g[1])); a = min(max(1.5 * (y - yt), 0.5), 12)
        for h in T.query(shapely.LineString([e, p + N[i] * (o + a)]), predicate="intersects"):
            if h in fora: continue
            yh = float(_cota(R[h][2], shapely.Point(e)))
            if yh > y + 1 and R[h][1][2] & 1: continue
            a = min(a, B[h].distance(shapely.Point(p + N[i] * o)) - 0.2)
            if yh > y - 1: return None
        g = p + N[i] * (o + a); yt = float(chao(g[0], g[1])); return (a, yt) if a > max(a0 + 0.5, 0.7 * (y - yt)) else None
    fila = [(w, i) for w in W for i in np.nonzero(w[6] >= 3)[0]]; visto = set(); passo = {}
    while fila:                                                    # anda a partir de cada talude, inclusive pela emenda
        w, i = fila.pop(0); z = passo.get((id(w), i), 0)
        if z >= 200: continue
        V = [(w, i + s) for s in (-1, 1) if 0 <= i + s < len(w[4])]
        if i in (0, len(w[4]) - 1):
            p = w[4][i]
            V += [(u, a % len(u[4])) for u, a in E.get((round(p[0]), round(p[2])), []) if u is not w and w[2][i] @ u[2][a] > 0.7 and abs(u[4][a][1] - p[1]) < 0.5]
        for u, b in V:
            if (id(u), b) in visto: continue
            visto.add((id(u), b)); v = u[3][b, 2 * u[1]]
            if v >= 3 and v >= 0.7 * (u[4][b, 1] - u[3][b, 2 * u[1] + 1]): continue
            x = alarga(u, b)
            if x is None: continue
            p = u[4][b, [0, 2]]; o = u[5][6][0]; novo.append(shapely.LineString([p + u[2][b] * (o + 0.2), p + u[2][b] * (o + x[0])]).buffer(1.8))
            u[3][b, 2 * u[1]], u[3][b, 2 * u[1] + 1] = x; n += 1; passo[(id(u), b)] = z + 1; fila.append((u, b))
    for w in W: w[5][6] = [w[5][6][0]] + [round(float(x), 1) for x in w[3].ravel()]
    if not novo: return n
    N_ = shapely.STRtree(novo)
    for c in cks.values():
        out = []
        for r in c.get("r", []):
            if r[2] & 1 or not 9 <= r[0] <= 14 or len(r[4]) < 6: out.append(r); continue
            q = _q(r); L = shapely.LineString(q[:, [0, 2]]); h = N_.query(L, predicate="intersects")
            if not len(h): out.append(r); continue
            D = L.difference(shapely.union_all([novo[x] for x in h]))
            for g in getattr(D, "geoms", [D]):
                if g.length < 5: continue
                a = np.array(g.coords); y = _cota(q, shapely.points(a))
                out.append([*r[:4], [v for p, hh in zip(a, y) for v in (round(float(p[0]), 1), round(float(hh), 2), round(float(p[1]), 1))]])
        if "r" in c: c["r"] = out
    return n

def _rot(g): return g.area <= 2500 and 12.566 * g.area > 0.8 * g.length ** 2   # miolo de rotatória
def ilhas(cks, sv=()):
    """ilha pequena fechada por pistas (1,5 a 150 m²): piso no nível delas (asfalto se estreita, grama se larga), sem talude por dentro.
    chunk["il"] = [[24 grama | 25 asfalto, [x,y,z * 3 por triângulo], [eixo do chão: ax,ay,az,bx,by,bz,meia largura]]]"""
    R, B = _pistas(cks, ponte=True); por = {}
    for i, (k, _, _) in enumerate(R): por.setdefault(k, []).append(i)
    vis = {}
    ln = shapely.STRtree([shapely.LineString(np.array(l[2:]).reshape(-1, 3)[:, [0, 2]]) for c in cks.values() for l in c.get("ln", []) if len(l) > 7])
    pl = shapely.points(np.array([(x, z) for x, z, *_ in sv]).reshape(-1, 2))
    for c in cks.values(): c.pop("il", None)
    for (a, b) in list(cks):
        I = [i for x in (-1, 0, 1) for z in (-1, 0, 1) for i in por.get((a + x, b + z), [])]
        if not por.get((a, b)): continue
        bx = shapely.union_all([B[i] for i in por[(a, b)]]).envelope.buffer(20); I = [i for i in I if B[i].intersects(bx)]
        U = shapely.union_all(B[I])
        for p in getattr(U, "geoms", [U]):
            for h in p.interiors:
                g = shapely.Polygon(h)
                if g.area >= 1.5 and (g.area <= 150 or _rot(g) or g.area <= 3000 and shapely.maximum_inscribed_circle(g).length < 1.5 and not len(ln.query(g, predicate="intersects"))): vis.setdefault((round(g.centroid.x), round(g.centroid.y)), (g, (a, b)))
    P = []; T = shapely.STRtree(B); n = [0, 0]
    for g, k in vis.values():
        I = T.query(g, predicate="dwithin", distance=0.5)
        g2 = g.buffer(0.08, join_style="mitre").segmentize(2.0); tr = shapely.constrained_delaunay_triangles(g2)
        co = np.array([np.array(t.exterior.coords)[:3] for t in tr.geoms]); pt = shapely.points(co.reshape(-1, 2))
        ds = np.array([np.abs(shapely.distance(pt, shapely.LineString(R[i][2][:, [0, 2]])) - R[i][1][1] / 2) for i in I]); ys = np.array([_cota(R[i][2], pt) for i in I])
        y = ys[ds.argmin(0), np.arange(len(pt))]
        ri_ = shapely.maximum_inscribed_circle(g).length
        pa, pb = shapely.STRtree(pt).query(pt, predicate="dwithin", distance=2 * ri_ + 1.5)
        if (np.abs(y[pa] - y[pb]) - 0.15 * shapely.distance(pt[pa], pt[pb])).max() > 2.0: continue   # lados em níveis diferentes: é talude ou viaduto, não ilha
        # Street View: triângulo pequeno é zebrado no asfalto; canteiro comprido ou ilha larga é grama
        kd = 24 if ri_ > 2.2 or ri_ > 0.3 and g.area > 14 * ri_ * ri_ else 25
        kd = next((v[2] for v, q in zip(sv, pl) if g.distance(q) < v[3]), kd); n[kd - 24] += 1
        X = np.c_[co.reshape(-1, 2)[:, 0], y - 0.02, co.reshape(-1, 2)[:, 1]]
        c = np.array(shapely.minimum_rotated_rectangle(g).exterior.coords)[:4]; l = np.hypot(*(c[1] - c[0])), np.hypot(*(c[2] - c[1]))
        e = ((c[0] + c[3]) / 2, (c[1] + c[2]) / 2) if l[0] >= l[1] else ((c[0] + c[1]) / 2, (c[2] + c[3]) / 2)
        ye = [float(y[np.hypot(*(co.reshape(-1, 2) - w).T).argmin()]) for w in e]
        cks[k].setdefault("il", []).append([kd, X.round(2).ravel().tolist(), None if g.area > 150 and not _rot(g) else [round(float(v), 2) for v in (e[0][0], ye[0], e[0][1], e[1][0], ye[1], e[1][1], min(l) * (0.42 if _rot(g) else 0.5))]])
        P.append((g, X))
    if not P: return n
    G = np.array([g for g, _ in P], dtype=object); TB = T; T = shapely.STRtree(G)
    for k, r, q in R:                                              # o piso da ilha encosta na pista: nada de talude nem muro ali
        if len(r) < 7 or not r[6]: continue
        d = np.gradient(q[:, [0, 2]], axis=0); d /= np.maximum(np.hypot(*d.T), 1e-6)[:, None]; nl = np.c_[d[:, 1], -d[:, 0]]; t = np.array(r[6][1:], float).reshape(-1, 4)
        for m, s in ((0, 1), (1, -1)):
            z = np.zeros(len(q), bool)
            for rec in (r[1] / 2 + 0.4, r[6][0] + 0.3):              # na borda da pista e onde o talude nasce (depois da calçada)
                pr = shapely.points(q[:, [0, 2]] + nl * s * rec); z[T.query(pr, predicate="dwithin", distance=0.3)[0]] = True
                for i, j in zip(*TB.query(pr, predicate="within")):  # nasce dentro de outra rua no mesmo nível
                    if R[j][1] is not r and not R[j][1][2] & 1 and not z[i] and abs(float(_cota(R[j][2], pr[i])) - q[i, 1]) < 1.2: z[i] = True
            t[z, 2 * m] = 0; t[z, 2 * m + 1] = q[z, 1]
        r[6] = [r[6][0]] + [round(float(x), 1) for x in t.ravel()]
    rt = np.array([_rot(g) and g.area > 20 for g in G])
    for c in cks.values():                                         # miolo de rotatória é só guia e grama (Street View): sem anel de calçada
        if not c.get("swi") or not rt.any(): continue
        V = np.array(c["swv"], float).reshape(-1, 3)[:, [0, 2]]; t = np.array(c["swi"]).reshape(-1, 3); e = np.array(c.get("swe") or [], int).reshape(-1, 2)
        def dentro(p): i, j = T.query(shapely.points(p), predicate="within"); m = np.zeros(len(p), bool); m[i[rt[j]]] = True; return m
        dt = dentro(V[t].mean(1))
        if not dt.any(): continue
        c["swi"] = t[~dt].ravel().tolist()
        if len(e): c["swe"] = e[~dentro(V[e].mean(1))].ravel().tolist()
    for c in cks.values():                                         # árvore da ilha fica de pé no piso
        t = c.get("t")
        if not t: continue
        A = np.array(t, float).reshape(-1, 5)
        for i, j in zip(*T.query(shapely.points(A[:, [0, 2]]), predicate="within")):
            X = P[j][1]; t[i * 5 + 1] = max(t[i * 5 + 1], round(float(X[np.hypot(X[:, 0] - A[i, 0], X[:, 2] - A[i, 2]).argmin(), 1]), 1))
    return n

def vistas(vias):
    """vias.json {"ilha": [lat, lon], "piso": "grama"|"asfalto", "raio": m}: piso visto no Street View"""
    return [((v["ilha"][1] + 45.88) * 102352, -(v["ilha"][0] + 23.2) * 110574, 24 if v["piso"] == "grama" else 25, v["raio"]) for v in vias if "ilha" in v]
def aplica(cks, vias, chao): return {"trilhos cortados": trilhos(cks), "trilhas na pista": trilhas(cks), "entalhes fechados": fendas(cks), "ilhas (grama, asfalto)": ilhas(cks, vistas(vias)), "bordas com talude novo": encostas(cks, chao)}
if __name__ == "__main__":
    import json, glob, os, sys, time, terra
    F = {tuple(map(int, os.path.basename(f)[:-5].split("_"))): f for f in glob.glob(sys.argv[1] + "/chunks/*.json")}
    C = {k: json.load(open(f, encoding="utf-8")) for k, f in F.items()}; H = {k: json.dumps(c) for k, c in C.items()}; t0 = time.time()
    print(aplica(C, json.load(open("tools/vias.json", encoding="utf-8")), terra.chao(sys.argv[1])), round(time.time() - t0), "s"); assert trilhos(C) == 0, "sobrou trilho sobre rua"
    if "--grava" in sys.argv:
        m = 0
        for k, c in C.items():
            if json.dumps(c) != H[k]: open(F[k], "w", encoding="utf-8").write(json.dumps(c, separators=(",", ":"), ensure_ascii=False)); m += 1
        print("blocos gravados", m)
