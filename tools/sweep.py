# varredura: árvore no asfalto, pilar sobre pista, pista soterrada, ponta de ponte sobre pista mais baixa.  sweep.py web/data
import json, glob, numpy as np, shapely, sys
W = sys.argv[1]
m = json.load(open(f'{W}/meta.json', encoding='utf-8'))
H = (np.fromfile(f'{W}/height.bin', '<u2').astype(np.float32) * m['hscale'] + m['hmin']).reshape(m['nz'], m['nx'])
def hgt(x, z):
    fx = np.clip((x - m['gx0']) / m['cell'], 0, m['nx'] - 1.001); fz = np.clip((z - m['gz0']) / m['cell'], 0, m['nz'] - 1.001)
    i, j = int(fx), int(fz); u, v = fx - i, fz - j
    return (H[j, i] * (1 - u) + H[j, i + 1] * u) * (1 - v) + (H[j + 1, i] * (1 - u) + H[j + 1, i + 1] * u) * v
ll = lambda x, z: (round(-23.2 - z / 110574, 5), round(-45.88 + x / 102352, 5))
segs, info, trees, piers, buried, bends, EN = [], [], [], [], [], [], {}
for f in glob.glob(f'{W}/chunks/*.json'):
    d = json.load(open(f, encoding='utf-8'))
    for r in d.get('r', []):
        cls, w, fl, q = r[0], r[1], r[2], r[4]
        ends = ((q[0], q[1], q[2]), (q[-3], q[-2], q[-1]))
        for x, y, z in ends: EN.setdefault((round(x), round(z)), []).append(fl & 1)
        if fl & 1 and cls <= 8: bends += ends
        if cls == 16: continue                                     # ferrovia
        for i in range(0, len(q) - 3, 3):
            segs.append(shapely.LineString([(q[i], q[i + 2]), (q[i + 3], q[i + 5])])); info.append((w / 2, (q[i + 1] + q[i + 4]) / 2, fl & 1, cls))
        if not fl & 1:
            for i in range(0, len(q), 3):
                g = hgt(q[i], q[i + 2])
                if g > q[i + 1] + 0.6: buried.append((round(float(g - q[i + 1]), 1), ll(q[i], q[i + 2]), cls))
    t = d.get('t', [])
    for i in range(0, len(t), 5): trees.append(t[i:i + 3])
    piers += d.get('bp', [])
T = shapely.STRtree(segs)
def onroad(x, z, pad, ok):
    P = shapely.Point(x, z); out = []
    for k in T.query(P.buffer(pad + 8)):
        hw, yy, br, cl = info[k]
        if not br and ok(yy) and segs[k].distance(P) < hw + pad: out.append((round(yy, 1), cl))
    return out
def show(t, L):
    print(t, len(L)); [print('  ', a) for a in L[:40]]
tr = [(ll(x, z), onroad(x, z, -0.3, lambda a: abs(a - y) < 2.5)) for x, y, z in trees]
show('arvores em pista de carro', [t for t in tr if any(o[1] <= 8 for o in t[1])])
pr = [(ll(p[0], p[2]), round(p[1], 1), onroad(p[0], p[2], 0.2, lambda a: a < p[1] + 3)) for p in piers]
show('pilares sobre pista', [t for t in pr if t[2]])
show('pontos de pista soterrados (>0.6 m)', sorted(buried, reverse=True))
bd = [(ll(x, z), round(y, 1), [o for o in onroad(x, z, 1.0, lambda a: a < y - 3) if o[1] <= 8 or o[1] == 15]) for x, y, z in bends if sum(EN[(round(x), round(z))]) < 2]   # emenda ponte-ponte não conta
show('pontas de ponte sobre pista mais baixa', [t for t in bd if t[2]])
# calçada em cima da pista (centro do triângulo a mais de 1 m para dentro da borda, na mesma cota)
sw = []
for f in glob.glob(f'{W}/chunks/*.json'):
    d = json.load(open(f, encoding='utf-8'))
    if not d.get('swv'): continue
    v = np.array(d['swv']).reshape(-1, 3); t = v[np.array(d['swi']).reshape(-1, 3)]; c = t.mean(1)
    ar = np.abs((t[:, 1, 0] - t[:, 0, 0]) * (t[:, 2, 2] - t[:, 0, 2]) - (t[:, 2, 0] - t[:, 0, 0]) * (t[:, 1, 2] - t[:, 0, 2])) / 2
    c, ar = c[ar > 0.5], ar[ar > 0.5]
    a, b = T.query(shapely.points(c[:, 0], c[:, 2]), predicate='dwithin', distance=6)
    S_ = np.array(segs, object)[b]; P_ = shapely.points(c[a, 0], c[a, 2]); dd = shapely.distance(P_, S_); t_ = shapely.line_locate_point(S_, P_); ln = shapely.length(S_)
    I = np.array([(i[0], i[1], i[3]) for i in (info[k] for k in b)]).reshape(-1, 3)
    for i in np.unique(a[(t_ > 0.05) & (t_ < ln - 0.05) & (dd < I[:, 0] - 1) & (np.abs(I[:, 1] - c[a, 1]) < 1) & (I[:, 2] <= 8)]): sw.append((tuple(map(float, ll(c[i, 0], c[i, 2]))), round(float(ar[i]), 1)))   # ponta de rua sem saída (arredondada) não conta
show('calcada em cima de pista de carro (triangulos)', sorted(sw, key=lambda s: -s[1]))
# rampa: trecho de via de carro (não ponta) mais íngreme que 25%
gr = []
for f in glob.glob(f'{W}/chunks/*.json'):
    for r in json.load(open(f, encoding='utf-8')).get('r', []):
        if r[0] <= 8 and r[2] & 5:
            q = np.array(r[4]).reshape(-1, 3); d = np.hypot(np.diff(q[:, 0]), np.diff(q[:, 2])); g = np.abs(np.diff(q[:, 1])) / np.maximum(d, .5)
            for k in np.nonzero((g > .25) & (d > 1.5))[0]: gr.append((tuple(map(float, ll(q[k, 0], q[k, 2]))), round(float(g[k]), 2)))
show('rampa > 25% em via erguida', sorted(gr, key=lambda s: -s[1]))
