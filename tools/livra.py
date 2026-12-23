"""Tira de cima do asfalto o que os dados puseram lá: torre de energia e placa andam até a beira (cabos junto), canto de prédio é aparado.
Uso avulso: python tools/livra.py web/data [--grava]"""
import math, numpy as np, shapely
from shapely.ops import nearest_points

def _pistas(cks, ponte=False):                                           # ponte: só os tabuleiros, com a cota
    L, W, Y = [], [], []
    for c in cks.values():
        for r in c.get("r", []):
            if (r[0] <= 8 or r[0] == 15) and bool(r[2] & 1) == ponte and len(r[4]) > 5: Y.append(min(r[4][1::3])); L.append(shapely.LineString(np.array(r[4]).reshape(-1, 3)[:, [0, 2]])); W.append(r[1] / 2)
    P = shapely.buffer(np.array(L, object), np.array(W), cap_style="flat"); return (P, shapely.STRtree(P)) + ((Y,) if ponte else ())

def torres(cks, P, T):
    """a base inteira (quadrado de 0,2 x altura, em qualquer giro) fica fora de pista, ponte e ciclovia; vai para o ponto livre mais próximo, sem entrar em prédio"""
    Q = _pistas(cks, True)[0]; C = [shapely.LineString((lambda q: (q[:, [0, 2]] + q[:, [4, 6]]) / 2)(np.array(r[2]).reshape(-1, 8))).buffer(r[0] / 2) for c in cks.values() for r in c.get("ci", []) if len(r[2]) > 8]
    import linhaverde; V = [*P, *Q, *C, *linhaverde.fatias()]; n = len(V); V += [shapely.make_valid(shapely.Polygon(np.array(b[5]).reshape(-1, 2))) for c in cks.values() for b in c.get("b", []) if b[0] < 8]; V = np.array(V, object); T = shapely.STRtree(V); mv = []
    for c in cks.values():
        pt = c.get("pt", [])
        for i in range(0, len(pt), 5):
            p = shapely.Point(pt[i], pt[i + 2]); f = pt[i + 4] * .142 + .5          # meia diagonal da base + folga
            if not (T.query(p, predicate="dwithin", distance=f - .1) < n).any(): continue
            U = shapely.union_all(shapely.buffer(V[T.query(p, predicate="dwithin", distance=60)], f)); q = nearest_points(U.boundary, p)[0]
            mv.append((p.x, p.y, q.x - p.x, q.y - p.y)); pt[i], pt[i + 2] = round(q.x, 1), round(q.y, 1)
    for c in cks.values():                                                # pontas dos cabos presas na torre (mísulas a até 13 m do eixo)
        pw = c.get("pw", [])
        for i in range(0, len(pw), 3):
            v = [m for m in mv if math.hypot(pw[i] - m[0], pw[i + 2] - m[1]) < 13]
            if v: _, _, dx, dz = min(v, key=lambda m: math.hypot(pw[i] - m[0], pw[i + 2] - m[1])); pw[i], pw[i + 2] = round(pw[i] + dx, 1), round(pw[i + 2] + dz, 1)
    print("torres: maior mudança", round(max([math.hypot(*m[2:]) for m in mv] or [0]), 1), "m")
    return len(mv)

def muros(cks, P, T):
    """muro ou grade atravessando a pista: sai inteiro se mais de 30% dele está nela; senão perde só esse pedaço"""
    n = 0
    for c in cks.values():
        B = []
        for b in c.get("b", []):
            g = shapely.make_valid(shapely.Polygon(np.array(b[5]).reshape(-1, 2))) if b[0] in (8, 9) and len(b[5]) > 5 else None; h = T.query(g, predicate="intersects") if g is not None else []
            U = shapely.union_all(P[h]) if len(h) else None
            if U is None or g.intersection(U).length / 2 < .3: B.append(b); continue
            n += 1; d = g.difference(U.buffer(.4))
            if d.area > .7 * g.area: B += [[*b[:5], np.round(np.array(q.exterior.coords)[:-1], 2).ravel().tolist(), *b[6:]] for q in getattr(d, "geoms", [d]) if q.length > 2]
        if "b" in c: c["b"] = B
    return n

def placas(cks, P, T, folga=0.5):
    n = 0
    for c in cks.values():
        for s in c.get("sg", []):
            p = shapely.Point(s[0], s[2])
            if s[6] not in (1, 3, 4) or not len(T.query(p, predicate="within")): continue     # só as de poste; letreiro fica na fachada
            U = shapely.union_all(P[T.query(p.buffer(40))]).buffer(folga); q = nearest_points(U.boundary, p)[0]
            s[0], s[2] = round(q.x, 1), round(q.y, 1); n += 1
    return n

def predios(cks, P, T, folga=0.4):
    n = 0; Q, S, Y = _pistas(cks, True)
    for c in cks.values():
        for b in c.get("b", []):
            if b[0] == 10 and b[6] == 0xe4e6e4: continue                      # cobertura de vaga (estac.py): passa por cima do corredor
            g = shapely.Polygon(np.array(b[5]).reshape(-1, 2))
            if not g.is_valid: continue
            h = [i for i in T.query(g, predicate="intersects") if P[i].intersection(g).buffer(-0.12).area > 0]
            h2 = [i for i in S.query(g, predicate="intersects") if abs(Y[i] - b[1]) < 1.5 and Q[i].intersection(g).buffer(-0.12).area > 0]   # tabuleiro rente ao chão do prédio
            if not h and not h2: continue
            d = g.difference(shapely.union_all([*P[h], *Q[h2]]).buffer(folga, join_style="mitre"))
            d = max(getattr(d, "geoms", [d]), key=lambda q: q.area).simplify(0.05)
            if d.area < 0.5 * g.area or d.interiors: continue     # via passa por baixo do prédio
            xy = np.array(d.exterior.coords)[:-1]
            if shapely.is_ccw(d.exterior) != shapely.is_ccw(g.exterior): xy = xy[::-1]
            b[5] = np.round(xy, 2).ravel().tolist(); n += 1
    return n

def aplica(cks):
    P, T = _pistas(cks); return {"muros fora da pista": muros(cks, P, T), "torres movidas": torres(cks, P, T), "placas movidas": placas(cks, P, T), "prédios aparados": predios(cks, P, T)}

if __name__ == "__main__":
    import json, glob, os, sys
    F = {os.path.basename(f)[:-5]: f for f in glob.glob(sys.argv[1] + "/chunks/*.json")}
    C = {k: json.load(open(f, encoding="utf-8")) for k, f in F.items()}; H = {k: json.dumps(c) for k, c in C.items()}
    print(aplica(C)); mud = [k for k, c in C.items() if json.dumps(c) != H[k]]; print("blocos mudados", mud)
    assert torres(C, *_pistas(C)) == placas(C, *_pistas(C)) == 0, "sobrou torre ou placa na pista"
    if "--grava" in sys.argv:
        for k in mud: open(F[k], "w", encoding="utf-8").write(json.dumps(C[k], separators=(",", ":"), ensure_ascii=False))
