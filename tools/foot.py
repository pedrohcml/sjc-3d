"""passagem de pedestre no chão cruzando pista de carro em cota diferente: foot.py web/data"""
import json, glob, sys, collections, numpy as np, shapely
W = sys.argv[1]; S, I, F = [], [], []
for f in glob.glob(W + '/chunks/*.json'):
    for n, r in enumerate(json.load(open(f, encoding='utf-8')).get('r', [])):
        q = np.array(r[4]).reshape(-1, 3)
        if r[0] <= 8 or r[0] == 15:
            for a, b in zip(q[:-1], q[1:]): S.append(shapely.LineString([a[[0, 2]], b[[0, 2]]])); I.append((r[1] / 2, a[1], b[1], r[2]))
        elif r[0] in (9, 10, 11, 12, 13, 14) and not r[2] & 5: F += [(f[-10:-5].strip('/\\s'), n, *p) for p in q]
T = shapely.STRtree(S); P = shapely.points([(p[2], p[4]) for p in F]); a, b = T.query(P, predicate='dwithin', distance=9)
d = shapely.distance(P[a], np.array(S, object)[b]); t = shapely.line_locate_point(np.array(S, object)[b], P[a], normalized=True)
h = collections.Counter(); bad = []
for i, j, di, ti in zip(a, b, d, t):
    w, y0, y1, fl = I[j]
    if di < w - 1 and not fl & 1:
        dy = F[i][3] - (y0 + (y1 - y0) * ti); k = min(int(abs(dy) / 0.5) / 2, 5); h[k] += 1
        if 0.45 < abs(dy) < 3: bad.append((round(float(dy), 1), F[i][0], F[i][1], round(F[i][2]), round(F[i][4])))
print(sorted(h.items())); print(len(bad), len({x[1:3] for x in bad})); print(sorted(bad, key=lambda x: -abs(x[0]))[::max(1, len(bad) // 12)])
