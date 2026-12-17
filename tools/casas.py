"""prédios que invadem pista de carro: casas.py web/data"""
import json, glob, sys, collections, numpy as np, shapely
W = sys.argv[1]; S, I, B = [], [], []
for f in glob.glob(W + '/chunks/*.json'):
    d = json.load(open(f, encoding='utf-8'))
    for r in d.get('r', []):
        if r[0] <= 8 and not r[2] & 5:
            q = np.array(r[4]).reshape(-1, 3)
            if len(q) > 1: S.append(shapely.LineString(q[:, [0, 2]]).buffer(r[1] / 2, cap_style='flat')); I.append((r[0], r[1]))
    B += [b for b in d.get('b', []) if b[0] < 8]
def poly(b):
    for v in b:
        if isinstance(v, list) and len(v) >= 6 and not isinstance(v[0], list): return shapely.Polygon(np.array(v[:len(v) // 2 * 2]).reshape(-1, 2)).buffer(0)
print('exemplo', str(B[0])[:200]); P = [poly(b) for b in B]; P = [p for p in P if p is not None and not p.is_empty]
T = shapely.STRtree(S); a, b = T.query(np.array(P, object), predicate='intersects'); best = collections.defaultdict(float)
for i, j in zip(a, b):
    g = P[i].intersection(S[j]); r = g.minimum_rotated_rectangle
    if r.geom_type == 'Polygon':
        c = list(r.exterior.coords); best[i] = max(best[i], min(np.hypot(c[0][0] - c[1][0], c[0][1] - c[1][1]), np.hypot(c[1][0] - c[2][0], c[1][1] - c[2][1])))
v = np.array(list(best.values())); print('prédios', len(P), '| encostam', len(v), '| >0,5 m', int((v > .5).sum()), '| >1 m', int((v > 1).sum()), '| >2 m', int((v > 2).sum()))
