"""Muros e grades da cidade (prédios de tipo 8 e 9): cada lance é uma caixa curta e reta, e na ladeira virava escadinha. Aqui cada ponta ganha a altura
média dos lances que se encontram nela, e o desenho (buildings.js) inclina o lance de uma ponta à outra: b[8] = [base, topo] a somar em cada um dos 4 cantos.
Uso: python tools/muros.py (regrava os chunks); build.py --rapido chama aplica()."""
import json, pathlib, numpy as np, shapely


def aplica(chunks):
    W = []
    for c in chunks.values():
        for b in c.get("b", []):
            if b[0] not in (8, 9): continue
            del b[8:]
            if len(b[5]) != 8: continue
            q = np.array(b[5], float).reshape(-1, 2); l = np.hypot(*(np.roll(q, -1, 0) - q).T); k = int(l[1] > l[0])          # k: aresta comprida
            if l[1 - k] < .8 and l[k] > .5: W.append((b, (q[k] + q[k - 1]) / 2, (q[k + 1] + q[(k + 2) % 4]) / 2, k))
    if not W: return 0
    P = np.array([w[1:3] for w in W]).reshape(-1, 2); y = np.array([w[0][1] for w in W]); t = np.array([w[0][1] + w[0][2] for w in W]); M = P.reshape(-1, 2, 2).mean(1)
    T = shapely.STRtree(shapely.points(M)); i, j = T.query(shapely.points(M), "dwithin", .12); pe, alto = np.full(len(W), 1e9), np.full(len(W), -1e9); np.minimum.at(pe, i, y[j]); np.maximum.at(alto, i, t[j])      # mureta e grade no mesmo lugar são um muro só
    i, j = shapely.STRtree(shapely.points(P)).query(shapely.points(P), "dwithin", .45); perto = abs(pe[i // 2] - pe[j // 2]) < 2; i, j = i[perto], j[perto]; n = np.bincount(i, minlength=len(P)); med = lambda v: np.bincount(i, v[j // 2], len(P)) / n - np.repeat(v, 2)
    db, dt = med(pe).reshape(-1, 2), med(alto).reshape(-1, 2)
    for m, (b, _, _, k) in enumerate(W):
        topo = dt[m] if t[m] > alto[m] - .05 else db[m]; e = [0] * 8          # cantos k e k-1 são a ponta 0
        for c, p in ((k, 0), ((k - 1) % 4, 0), (k + 1, 1), ((k + 2) % 4, 1)): e[c * 2], e[c * 2 + 1] = round(float(db[m, p]), 2), round(float(topo[p]), 2)
        if any(e): b += [None] * (6 - len(b)) + ([None] if len(b) < 7 else []) + ([None] if len(b) < 8 else []) + [e]
    return len(W)


def serra(chunks):                                              # maior degrau entre o topo de lances que se encontram
    P, t = [], []
    for c in chunks.values():
        for b in c.get("b", []):
            if b[0] == 9 and len(b[5]) == 8:
                e = b[8] if len(b) > 8 else [0] * 8
                for k in range(4): P.append(b[5][k * 2:k * 2 + 2]); t.append(b[1] + b[2] + e[k * 2 + 1])
    i, j = shapely.STRtree(shapely.points(P)).query(shapely.points(P), "dwithin", .3); t = np.array(t); return np.percentile(abs(t[i] - t[j])[i < j], [50, 90, 99]).round(2).tolist()


if __name__ == "__main__":
    D = pathlib.Path(__file__).parents[1] / "web/data/chunks"; C = {f: json.loads(f.read_text(encoding="utf-8")) for f in D.glob("*.json")}; a = {f: json.dumps(c, separators=(",", ":")) for f, c in C.items()}
    print("degrau p50/p90/p99 antes", serra(C)); n = aplica(C); m = 0; d = serra(C); print("depois", d, "lances", n); assert d[1] < .1
    for f, c in C.items():
        if (s := json.dumps(c, separators=(",", ":"))) != a[f]: f.write_text(s, encoding="utf-8"); m += 1
    print("chunks", m)
