"""Recua para trás da calçada os prédios que invadem a rua (letreiros da fachada vão junto).
1) desloca o prédio inteiro, se couber sem entrar em vizinho nem em outra rua; 2) senão, recua só a fachada (recorta a frente).
Uso: recuo.aplica(chunks, SWW) no build.  Simulação sobre o mapa pronto: python tools/recuo.py web/data"""
import collections, numpy as np, shapely, shapely.affinity
FOLGA, MOVE_MAX, MIN_AREA = 0.15, 5.0, 12.0          # m, m, m²
aff = shapely.affinity.translate


def faixa(r, sww, calcada=True):
    """pista + calçada de um registro de rua (lado sem calçada só até a borda da pista)"""
    cls, w, fl, _, q = r[:5]; q = np.array(q).reshape(-1, 3)[:, [0, 2]]; s = sww.get(cls, 0)
    if len(q) < 2 or fl & 1 or not (cls <= 8 or cls == 15):      # ponte passa por cima
        return []
    l = shapely.LineString(q); out = [l.buffer(w / 2 + FOLGA, cap_style="flat")]
    if calcada and s and not fl & 4:
        out += [l.buffer(sd * (w / 2 + s + FOLGA), single_sided=True) for sd, bit in ((-1, 32), (1, 64)) if not fl & bit]   # 32 esquerda = (tz,-tx) = negativo
    return [shapely.make_valid(g) for g in out]


def poligono(v):
    g = shapely.Polygon(v); return g if g.is_valid else g.buffer(0)


def recorta(v, c, perda=0.5):
    """anel novo com a frente recuada: retângulo continua retângulo (telhado de 4 águas); senão, diferença"""
    if len(v) == 4:
        best = None
        for i in range(4):                                       # encosta o lado i no meio do caminho até o lado oposto
            a, b, d, e = (v[(i + k) % 4] for k in range(4)); lo, hi = 0.0, 1.0
            if poligono(np.array([a + (e - a) * .95, b + (d - b) * .95, d, e])).intersection(c).area > 0.02:
                continue
            for _ in range(9):
                m = (lo + hi) / 2
                if poligono(np.array([a + (e - a) * m, b + (d - b) * m, d, e])).intersection(c).area > 0.02: lo = m
                else: hi = m
            n = np.array([a + (e - a) * hi, b + (d - b) * hi, d, e])
            if best is None or poligono(n).area > poligono(best).area: best = n
        if best is not None and poligono(best).area > min(MIN_AREA, perda * poligono(v).area) and poligono(best).area > perda * poligono(v).area:
            return best
    g = poligono(v).difference(c).buffer(-0.4, join_style="mitre").buffer(0.4, join_style="mitre").simplify(0.1)   # sem lasca fina
    g = max(getattr(g, "geoms", [g]), key=lambda p: p.area)
    return None if g.is_empty or g.geom_type != "Polygon" or g.area < min(MIN_AREA, perda * poligono(v).area) else np.array(g.exterior.coords)[:-1]


def aplica(chunks, sww):
    R = [r for ck in chunks.values() for r in ck.get("r", [])]
    S = [g for r in R for g in faixa(r, sww)]; S2 = [g for r in R for g in faixa(r, sww, False)]; T2 = shapely.STRtree(S2)
    B = [b for ck in chunks.values() for b in ck["b"] if b[0] < 8]
    P = [poligono(np.array(b[5]).reshape(-1, 2)) for b in B]; A = np.array(P, object); T = shapely.STRtree(S); TB = shapely.STRtree(A)
    ig, ir = T.query(A, predicate="intersects"); hit = collections.defaultdict(list)
    for i, j in zip(ig, ir): hit[int(i)].append(int(j))
    n = collections.Counter(); novo = {}; sem = []
    for i, js in hit.items():
        p = P[i]; c = shapely.union_all([S[j] for j in js]); dentro = p.intersection(c)
        if dentro.area < 0.3: continue
        n["invadiam"] += 1; v = np.array(B[i][5]).reshape(-1, 2); q = None
        viz = [P[k] if k not in novo else novo[k][0] for k in TB.query(p.buffer(MOVE_MAX + 1)) if k != i]
        viz = shapely.union_all(viz) if viz else shapely.Polygon(); ja = p.intersection(viz).area
        e = v[(np.arange(len(v)) + 1) % len(v)] - v; L = np.hypot(*e.T); e = e[L > 1] / L[L > 1][:, None]; e = np.unique(np.round(e, 2), axis=0)
        dirs = np.concatenate([np.c_[e[:, 1], -e[:, 0]], np.c_[-e[:, 1], e[:, 0]]]) if len(e) else []
        dirs = np.unique(np.round(dirs, 2), axis=0)
        for d in (0.5, 1, 1.5, 2, 2.5, 3, 4, MOVE_MAX):          # menor deslocamento que resolve, perpendicular às paredes
            for x, z in dirs:
                g = aff(p, x * d, z * d)
                if g.intersection(c).area < 0.05 and g.intersection(viz).area <= ja + 0.3 and \
                   all(g.intersection(S[j]).area < 0.05 for j in T.query(g)):
                    q = (g, v + [x * d, z * d], (x * d, z * d)); break
            if q: break
        if q: n["deslocados"] += 1
        else:
            r = recorta(v, c)
            k = "fachada recuada"
            if r is None:                                        # sem lote atrás da calçada: ao menos a pista fica livre
                r = recorta(v, shapely.union_all([S2[j] for j in T2.query(p)]), 0.2); k = "recuado só até a pista"
            if r is None: n["sem espaço (mantido)"] += 1; sem.append(p); continue
            n[k] += 1; n["área perdida m²"] += int(p.area - poligono(r).area); q = (poligono(r), r, None)
        novo[i] = q
    # letreiros encostados na fachada antiga acompanham
    old = [P[i] for i in novo]; ids = list(novo); TO = shapely.STRtree(old)
    for ck in chunks.values():
        for s in ck.get("sg") or []:
            if s[6] not in (0, 5, 7): continue                     # só letreiro e toldo: placa de rua e de trânsito ficam no poste
            o = shapely.Point(s[0], s[2]); k = TO.query_nearest(o, max_distance=0.8, all_matches=False)
            if not len(k) or old[k[0]].exterior.distance(o) > 0.8: continue
            g, _, t = novo[ids[k[0]]]
            if t is None:
                e = g.exterior; w = e.interpolate(e.project(o)); f = old[k[0]].exterior.distance(o); dx, dz = w.x - o.x, w.y - o.y
                l = np.hypot(dx, dz)
                if l < 0.8: continue
                t = (dx * (1 - f / l), dz * (1 - f / l))
            s[0], s[2] = round(s[0] + t[0], 2), round(s[2] + t[1], 2); n["letreiros"] += 1
    for i, q in novo.items():
        B[i][5] = [round(float(x), 2) for x in q[1].ravel()]
        if len(q[1]) != 4: B[i][3] = 0
    fora = set()                                                # ainda dentro da pista (sem lote atrás): sai, nunca prédio no meio da rua
    for i in hit:
        g = poligono(np.array(B[i][5]).reshape(-1, 2)); k = T2.query(g, predicate="intersects")
        if len(k) and g.intersection(shapely.union_all([S2[j] for j in k])).area > max(1, 0.3 * g.area): fora.add(id(B[i]))   # só o que está mesmo na rua: prédio grande tocado por via interna fica
    for ck in chunks.values(): ck["b"] = [b for b in ck["b"] if id(b) not in fora]
    n["removidos da pista"] = len(fora)
    return dict(n), sem


def poda(chunks):
    """tira as árvores cujo tronco ficou dentro de prédio"""
    import lotes                                                 # e as das calçadas que no Street View não têm árvore (junta.json "sem_arvore")
    T = shapely.STRtree([poligono(np.array(b[5]).reshape(-1, 2)) for ck in chunks.values() for b in ck["b"] if b[0] < 8] + [shapely.Polygon(lotes._xz(q)) for q in lotes._N.get("sem_arvore", [])]); n = 0
    for ck in chunks.values():
        if ck.get("t"):
            t = np.array(ck["t"], float).reshape(-1, 5); k = np.ones(len(t), bool); k[T.query(shapely.points(t[:, 0], t[:, 2]), predicate="within")[0]] = False
            if not k.all(): n += int((~k).sum()); ck["t"] = t[k].ravel().tolist()
    return n


if __name__ == "__main__":
    import sys, glob, json, os, time
    S_ = {2: 3.2, 3: 3.0, 4: 2.8, 5: 2.2, 6: 2.0, 7: 2.0, 15: 2.0}
    C = {os.path.basename(f)[:-5]: json.load(open(f, encoding="utf-8")) for f in glob.glob(sys.argv[1] + "/chunks/*.json")}
    # recorte de teste
    a = recorta(np.array([[0, 0], [10, 0], [10, 10], [0, 10.]]), shapely.box(-1, -1, 11, 2)); assert len(a) == 4 and abs(poligono(a).area - 80) < .5
    t = time.time(); n, q = aplica(C, S_); print(n, f"{time.time() - t:.0f}s")
    print("mantidos, maiores:", [(int(p.area), int(p.centroid.x), int(p.centroid.y)) for p in sorted(q, key=lambda p: -p.area)[:12]])
    print("segunda passada:", aplica(C, S_)[0])
