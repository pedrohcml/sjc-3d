"""Réplica 1:1 da beira das vias (Street View e satélite). Cada via tem um arquivo em tools/vias/ com lotes, muros e árvores em
coordenadas da rua: s = metros a partir da ponta inicial do eixo, d = distância do eixo; lado "L" (leste) ou "O" (oeste).
Aqui se acerta a massa dos prédios, o piso da frente dos lotes e as árvores; as fachadas saem em web/data/replica.json, desenhado por web/js/replica.js.
Teste: python tools/replica.py [--grava]"""
import importlib, json, pathlib, sys, numpy as np, shapely, shapely.ops
import terra

SAIDA = pathlib.Path(__file__).parents[1] / "web/data/replica.json"
VIAS = ["nove", "sj", "ab", "nd", "an", "cr", "ss", "qz", "jg", "rj", "fl", "hv", "bb", "ac", "cj", "gd"]
SEED = 590                                                     # parede lisa, sem caixa d'água: a fachada é desenhada por cima
TRECHO = 90                                                    # m de rua por grupo de desenho
R = lambda q: np.round(np.asarray(q, float), 2).ravel().tolist()
pol = lambda r: shapely.make_valid(shapely.Polygon(np.array(r, float).reshape(-1, 2)))
partes = lambda g: [p for p in shapely.get_parts(g) if p.geom_type == "Polygon" and p.area > .05]


class Eixo:
    def __init__(e, pts): e.L = shapely.LineString(pts); e.n = e.L.length
    def xz(e, s, d, lado="L"):
        """ponto da rua; d positivo para o lado pedido"""
        a, b = (shapely.get_coordinates(e.L.interpolate(np.clip(s, 4, e.n - 4) + o))[0] for o in (-4, 4)); u = (b - a) / np.hypot(*(b - a)); c = shapely.get_coordinates(e.L.interpolate(np.clip(s, 0, e.n)))[0] + u * (min(s, 0) + max(s - e.n, 0))
        return c + np.array([-u[1], u[0]]) * d * (1 if lado == "L" else -1)
    def ret(e, lado, s0, s1, d0, d1): return [e.xz(s0, d0, lado), e.xz(s1, d0, lado), e.xz(s1, d1, lado), e.xz(s0, d1, lado)]


# posição de a (meio) e w (largura) em cada peça de fachada: lote aparado na esquina encolhe as peças junto com a parede
AW = {"b": (1, 3), "c": (1,), "s": (2, 4), "v": (1, 3), "j": (1, 3), "p": (1, 2), "t": (1, 3), "r": (1, 3), "sac": (1, 3), "gab": (1, 3), "tot": (1,), "vg": (1, 2), "esc": (1, 2), "cant": (1, 3), "bus": (1,), "sol": (1,), "vol": (1, 4), "hexa": (1, 3)}
def encolhe(f, k):
    o = []
    for q in f:
        q = list(q)
        for i in AW.get(q[0], ()):
            if i < len(q) and isinstance(q[i], (int, float)): q[i] = round(q[i] * k, 2)
        if q[0] == "j" and k < .85: q[5] = max(1, round(q[5] * k))
        o.append(q)
    return o


def apara(E, L, ring, veda):
    """tira do lote o que cai em pista ou calçada: retângulo encolhe pelo lado mais barato; contorno do mapa é cortado"""
    g = shapely.make_valid(shapely.Polygon(ring))
    if g.intersection(veda).area < .4 or L.get("some") and "ret" in L and L["ret"][3] - L["ret"][2] < 1.1: return ring     # cobertura de posto e muro-fachada ficam soltos por cima do pátio
    if "ret" in L:
        r = list(L["ret"])
        for _ in range(160):
            A = shapely.Polygon(E.ret(L["lado"], *r)); x = A.intersection(veda).area
            if x < .4 or min(r[1] - r[0], r[3] - r[2]) < 3: break
            n = [[*r[:i], r[i] + (.5 if i in (0, 2) else -.5), *r[i + 1:]] for i in range(4)]; r = max(n, key=lambda q: (x - (B := shapely.Polygon(E.ret(L["lado"], *q))).intersection(veda).area) / max(A.area - B.area, .01))
        if x < .4 and A.area > .55 * g.area: return shapely.get_coordinates(A)[:4]
    m = max(partes(g.difference(veda).buffer(-.8, join_style="mitre").buffer(.8, join_style="mitre")), key=lambda q: q.area, default=None)
    return None if m is None or m.area < 12 else shapely.get_coordinates(shapely.Polygon(m.exterior).simplify(.25))[:-1]


def desfaz(chunks):
    """devolve prédios, árvores, letreiros e piso ao que eram; roda antes das outras ferramentas"""
    for c in chunks.values():
        if "rp" not in c: continue
        r = c.pop("rp")
        for k, passo in (("b", 1), ("t", 5), ("sg", 1), ("r", 1)):
            if k not in r: continue
            v = c.get(k, []); v = [v[i:i + passo] for i in range(0, len(v), passo)] if passo > 1 else v; v = v[:len(v) - r[k][0]] if r[k][0] else v
            for i, o in r[k][1]: v.insert(i, o)
            v = [x for o in v for x in o] if passo > 1 else v
            if v or k in c: c[k] = v
            if k == "sg" and not v: c.pop(k, None)
        for q, i, o in r.get("x", []): c[q][i:i + len(o)] = o
        a, b, d = r["p"]
        if "pv" in c and len(c["pv"]) >= a: c["pv"], c["pi"], c["pe"] = c["pv"][:a], c["pi"][:b], c["pe"][:d]; c["pk"] = c["pk"][:a // 3] if isinstance(c.get("pk"), list) and any(c["pk"][:a // 3]) else 0


def aplica(chunks, H, meta):
    desfaz(chunks); C, CH, GX, GZ = meta["cell"], meta["ch"], meta["gx0"], meta["gz0"]; Hr = H.ravel()
    chave = lambda x, z: f"{int((x - GX) // CH)}_{int((z - GZ) // CH)}"
    chao = lambda x, z: (lambda k, w: (Hr[k] * w).sum(1))(*terra.malha(None, meta, np.c_[x, z])); J, n = [], {}
    tira = {k: {"b": set(), "t": set(), "sg": set(), "r": set()} for k in chunks}; poe = {k: {"b": [], "t": [], "sg": [], "r": []} for k in chunks}; nova = {}
    def troca(k, i, r):                                         # rua regravada: a mesma pode ser mexida por duas vias
        if (k, i) in nova: poe[k]["r"][nova[k, i]] = r
        else: tira[k]["r"].add(i); nova[k, i] = len(poe[k]["r"]); poe[k]["r"].append(r)
        return r

    def tris(g):                                                # recorte pela malha do terreno, como em oriente.py
        x0, z0, x1, z1 = g.bounds; i, j = [q.ravel() for q in np.meshgrid(np.arange(int((x0 - GX) // C), int((x1 - GX) // C) + 1), np.arange(int((z0 - GZ) // C), int((z1 - GZ) // C) + 1), indexing="ij")]; x, z = GX + i * C, GZ + j * C; a, b, c, d = [np.stack(q, 1) for q in ((x, z), (x + C, z), (x, z + C), (x + C, z + C))]
        m = shapely.polygons(np.stack([np.stack([a, b, c], 1), np.stack([b, d, c], 1)], 1).reshape(-1, 3, 2)); shapely.prepare(g); m = m[shapely.intersects(g, m)]; p = shapely.get_parts(shapely.intersection(g, m, grid_size=.01)); p = shapely.get_parts(p); p = p[(shapely.get_type_id(p) == 3) & (shapely.area(p) > 0)]
        o = [np.array(t.exterior.coords)[:3] for t in shapely.get_parts(shapely.constrained_delaunay_triangles(p))]
        return o

    for nome in VIAS:
        V = importlib.import_module("vias." + nome); E = Eixo(V.EIXO); zona = E.L.buffer(75); colhe = shapely.union_all([zona] + [shapely.Polygon(r) for _, r in getattr(V, "CHAO", [])]); viz = [k for k in chunks if zona.intersects(shapely.box(*(lambda i, j: (GX + i * CH, GZ + j * CH, GX + i * CH + CH, GZ + j * CH + CH))(*map(int, k.split("_")))))]
        # ---- o que existe: prédios, pistas, calçadas, pátios
        P = [(k, i, pol(b[5]), b) for k in viz for i, b in enumerate(chunks[k].get("b", [])) if b[0] < 8 and len(b[5]) > 5]; P = [p for p in P if p[2].intersects(zona)]; T = shapely.STRtree([p[2] for p in P])
        # pátio antigo suspenso (mais de 1,5 m acima do chão) onde entra lote novo: sai, e o piso da frente é refeito no chão
        lotes = shapely.union_all([shapely.Polygon(E.ret(L["lado"], *L["ret"])).buffer(12) for L in V.LOTES if "ret" in L]); shapely.prepare(lotes)
        for k in viz:
            c = chunks[k]
            if not c.get("pi"): continue
            p = np.array(c["pv"], float).reshape(-1, 3); alto = p[:, 1] - chao(p[:, 0], p[:, 2]) > 1.5; t = np.array(c["pi"]).reshape(-1, 3); m = p[t].mean(1); x = c.setdefault("rp", {}).setdefault("x", []); c["rp"].setdefault("p", [len(c["pv"]), len(c["pi"]), len(c.get("pe", []))])
            for i in np.nonzero(alto[t].any(1) & (t[:, 0] != t[:, 1]) & shapely.contains_xy(lotes, m[:, 0], m[:, 2]))[0]: i = int(i) * 3; x.append(["pi", i, c["pi"][i:i + 3]]); c["pi"][i:i + 3] = [0, 0, 0]
            e = np.array(c.get("pe", []), float).reshape(-1, 8)
            for i in np.nonzero((np.maximum(e[:, 1] - chao(e[:, 0], e[:, 2]), e[:, 5] - chao(e[:, 4], e[:, 6])) > 1.4) & shapely.contains_xy(lotes, (e[:, 0] + e[:, 4]) / 2, (e[:, 2] + e[:, 6]) / 2))[0] if len(e) else []: i = int(i) * 8; x.append(["pe", i, c["pe"][i:i + 8]]); c["pe"][i:i + 8] = [0] * 8
        frente = shapely.union_all([shapely.Polygon(E.ret(l, a, b, 4, d[0] if d else 14)) for l, a, b, _, *d in V.PISO] + [shapely.Polygon(E.ret(L["lado"], *L["ret"][:2], 4, L["ret"][3])) for L in V.LOTES if "ret" in L]).buffer(2); shapely.prepare(frente)
        # ---- viela retirada (SEM_RUA): a calçada dela sai junto, para não sobrar guia em volta do lote
        some, fica_ = [], []
        for k in viz if getattr(V, "SEM_RUA", 0) else ():
            for r in chunks[k].get("r", []):
                if r[0] == 9: continue
                l = shapely.LineString(np.array(r[4], float).reshape(-1, 3)[:, [0, 2]]); (some if r[0] in (8, 15) and any(l.distance(shapely.Point(E.xz(s, d, lado))) < 3 for lado, s, d in V.SEM_RUA) else fica_).append(l.buffer(r[1] / 2 + 2.4))
        if some:
            some = shapely.union_all(some).difference(shapely.union_all(fica_)); shapely.prepare(some)
            for k in viz:
                c = chunks[k]
                if not c.get("swi"): continue
                p = np.array(c["swv"], float).reshape(-1, 3)[:, [0, 2]]; x = c.setdefault("rp", {}).setdefault("x", []); c["rp"].setdefault("p", [len(c.get("pv", [])), len(c.get("pi", [])), len(c.get("pe", []))])
                for q, n_ in (("swi", 3), ("swe", 2)):
                    f = np.array(c.get(q, []), int).reshape(-1, n_)
                    for i in np.nonzero((f[:, 0] != f[:, 1]) & shapely.contains_xy(some, *p[f].mean(1).T))[0] if len(f) else (): i = int(i) * n_; x.append([q, i, c[q][i:i + n_]]); c[q][i:i + n_] = [0] * n_
        rua, piso, calc = [], [], []
        for k in viz:
            c = chunks[k]
            for i, r in enumerate(c.get("r", [])):
                if (k, i) in nova: r = poe[k]["r"][nova[k, i]]
                if r[0] == 9 and hasattr(V, "GUIA") and E.L.buffer(3).contains(shapely.LineString(np.array(r[4], float).reshape(-1, 3)[:, [0, 2]])): tira[k]["r"].add(i)     # calçadão: o piso é desenhado em JS
                if r[0] == 9 or r[2] & 1: continue
                l = shapely.LineString(np.array(r[4], float).reshape(-1, 3)[:, [0, 2]])
                if r[0] in (8, 15) and any(l.distance(shapely.Point(E.xz(s, d, lado))) < 3 for lado, s, d in getattr(V, "SEM_RUA", [])): tira[k]["r"].add(i); continue     # viela do mapa que na foto não existe
                if getattr(V, "SEM_FIOS", 0) and not r[2] & 131072 and E.L.buffer(3).contains(l): r = troca(k, i, [*r[:2], r[2] | 131072, *r[3:]])     # fiação enterrada: sem poste de concreto
                if hasattr(V, "LARGURA") and E.L.buffer(3).contains(l) and E.L.project(l.interpolate(.5, True)) < V.LARGURA[0]: r = troca(k, i, [r[0], V.LARGURA[1], *r[2:]])     # pista que na foto é mais estreita que a classe do mapa
                if len(r) > 6 and r[6]:         # rua em aterro: do lado dos lotes o piso encosta na calçada, sem talude de grama por cima
                    q = np.array(r[4], float).reshape(-1, 3)[:, [0, 2]]; g = np.gradient(q, axis=0); g /= np.maximum(np.hypot(*g.T), 1e-9)[:, None]; tal = list(r[6]); o = tal[0] + 1.5
                    for lado_, sg in ((0, 1), (1, -1)):
                        for j in np.nonzero(shapely.contains_xy(frente, q[:, 0] + g[:, 1] * sg * o, q[:, 1] - g[:, 0] * sg * o))[0]:
                            if tal[1 + j * 4 + lado_ * 2] >= 0: tal[1 + j * 4 + lado_ * 2:3 + j * 4 + lado_ * 2] = 0, 9999     # 9999: lote na beira, sem defensa nem barranco (streetscape.js)
                    if tal != r[6]:
                        r = troca(k, i, [*r[:6], tal, *r[7:]])
                if l.intersects(colhe): (rua if r[0] <= 8 or r[0] == 15 else piso).append(l.buffer(r[1] / 2, cap_style="flat"))
            for v, i, o in (("swv", "swi", calc), ("pv", "pi", piso)):
                if c.get(i): q = np.array(c[v], float).reshape(-1, 3)[:, [0, 2]][np.array(c[i]).reshape(-1, 3)]; o += [p for p in shapely.polygons(q) if p.is_valid and p.intersects(colhe)]
            for f in c.get("ci", []): q = np.array(f[2], float).reshape(-1, 8); calc += [p for p in shapely.polygons(np.stack([q[:-1, [0, 2]], q[1:, [0, 2]], q[1:, [4, 6]], q[:-1, [4, 6]]], 1)) if p.is_valid and p.intersects(colhe)]      # ciclovia
            if c.get("vg"): piso += [p for p in shapely.polygons(np.array(c["vg"], float).reshape(-1, 4, 3)[:, :, [0, 2]]) if p.is_valid and p.intersects(colhe)]
        pista = shapely.union_all(rua).difference(shapely.union_all(calc)); shapely.prepare(pista); rua = shapely.union_all(rua + calc); duro = rua.union(shapely.union_all(piso)); rua3 = rua.buffer(.3); shapely.prepare(rua3); veda = rua.buffer(.2); shapely.prepare(veda)
        # ---- rua em aterro: a frente do lote acompanha a calçada (rampa de 8% que vai caindo) em vez de ficar enterrada atrás dela
        eixos = [(q[:-1], q[1:], r[1] / 2) for k in viz for i, r in enumerate(chunks[k].get("r", [])) if r[0] < 8 and not r[2] & 1 and (i not in tira[k]["r"] or (k, i) in nova) and len(q := np.array(r[4], float).reshape(-1, 3)) > 1]
        ea, eb, ew = np.concatenate([q[0] for q in eixos]), np.concatenate([q[1] for q in eixos]), np.concatenate([np.full(len(q[0]), q[2]) for q in eixos]); ET = shapely.STRtree(shapely.linestrings(np.stack([ea[:, [0, 2]], eb[:, [0, 2]]], 1)))
        def frontal(x, z, ea=ea, eb=eb, ew=ew, ET=ET):
            y = chao(x, z); p = np.c_[x, z].astype(float); (i, j), d = ET.query_nearest(shapely.points(p), max_distance=45, return_distance=True, all_matches=False)
            a, w = ea[j], eb[j] - ea[j]; f = np.clip(((p[i] - a[:, [0, 2]]) * w[:, [0, 2]]).sum(1) / np.maximum((w[:, [0, 2]] ** 2).sum(1), 1e-9), 0, 1); q = np.maximum(d - ew[j] - 2.5, 0); y = np.array(y, float); y[i] = np.maximum(y[i], a[:, 1] + w[:, 1] * f - .08 * q - .004 * q * q); return y
        # ---- beira da calçada, lado a lado, sem os buracos das esquinas
        beira = {}
        if hasattr(V, "GUIA"): beira = dict.fromkeys("LO", lambda s, g=V.GUIA: g)     # rua de pedestre, sem guia
        for lado in "LO" if not beira else "":
            S = np.arange(0, E.n + 1, 2.); v = np.full(len(S), np.nan); al = getattr(V, "ALCANCE", {}).get(lado, 15)     # ALCANCE: até onde procurar a beira quando a outra pista fica desse lado do eixo
            for i, s in enumerate(S):
                g = [shapely.get_coordinates(p) for p in shapely.get_parts(shapely.LineString([E.xz(s, 0, lado), E.xz(s, al + 5, lado)]).intersection(rua3)) if p.length > .5]
                if g: f = max(np.hypot(*(q - E.xz(s, 0, lado)).T).max() for q in g) - .3; v[i] = f if f < al else np.nan
            b = np.isnan(v); v[b] = np.interp(S[b], S[~b], v[~b]); m = np.array([np.median(v[max(0, i - 4):i + 5]) for i in range(len(v))]); beira[lado] = lambda s, m=m, S=S: float(np.interp(s, S, m))
        V.beira = beira; G = {}
        def grupo(s): return G.setdefault(int(max(0, min(s, E.n)) // TRECHO), {"l": [], "m": [], "p": []})
        # ---- lotes
        frentes, novos, jard = [], [], []; fora = 0; cortes = []
        vaos = []                                               # fresta de até 2,5 m entre dois lotes de comércio some: na rua as paredes se encostam
        for L in V.LOTES:
            if "ret" in L: r = L["ret"]
            else:
                i = [i for i in T.query(shapely.Point(E.xz(*L["em"], L["lado"])), "intersects") if P[i][3][0] != 4 or L.get("k") == 4]
                if not i or L["em"][1] > 34: continue
                q = shapely.points(shapely.get_coordinates(P[i[0]][2])); q = [(E.L.project(a), a.distance(E.L)) for a in q]; r = (min(a for a, _ in q), max(a for a, _ in q), min(d for _, d in q), 0)
            vaos.append((L["lado"], *r[:3], L))
        larg = {}
        for l, a, b, d, L in vaos:
            if "ret" not in L or L.get("hip") or b - a < 3: continue
            r = list(L["ret"])
            for l2, a2, b2, d2, M in vaos:
                if M is L or l2 != l or abs(d2 - d) > 7: continue
                for lado_, g0, g1 in ((1, b, a2), (0, b2, a)):
                    if .05 < g1 - g0 < 2.5 and not any(m[0] == l and min(m[1], m[2]) < g1 and max(m[1], m[2]) > g0 for m in V.MUROS): m = (g0 + g1) / 2 if "ret" in M and not M.get("hip") else (g1 if lado_ else g0); r[lado_] = m - .02 if lado_ else m + .02
            larg[id(L)] = r
        for L in V.LOTES:
            L = {**L, "ret": larg[id(L)]} if id(L) in larg else L; lado, at = L["lado"], L.get("em"); alvo = None
            if "ret" in L:
                ring = shapely.get_coordinates(shapely.Polygon(E.ret(lado, *L["ret"])))[:4]; g = shapely.Polygon(ring)
                for i in T.query(g.buffer(-.4), "intersects"):       # o contorno novo toma o lugar do que estava ali
                    if P[i][2].intersection(g).area > .3 * min(P[i][2].area, g.area) or P[i][2].intersection(g).area > 25: tira[P[i][0]]["b"].add(P[i][1])
                s0, s1, d0 = L["ret"][:3]; g = shapely.Polygon(E.ret(lado, s0, s1, min(beira[lado]((s0 + s1) / 2), d0 - .5), d0))
                for i in T.query(g, "intersects") if hasattr(V, "FAIXA") else ():                   # casa do mapa plantada na frente do lote recuado
                    if P[i][2].intersection(g).area > .5 * P[i][2].area or P[i][2].intersection(g).area > 12: tira[P[i][0]]["b"].add(P[i][1])
            else:
                i = [i for i in T.query(shapely.Point(E.xz(*at, lado)), "intersects") if P[i][3][0] != 4 or L.get("k") == 4]
                if not i: print("lote sem prédio:", nome, lado, at); fora += 1; continue
                alvo = P[i[0]]; tira[alvo[0]]["b"].add(alvo[1]); ring = np.array(alvo[3][5], float).reshape(-1, 2)
            for p in L.get("sai", []):
                for i in T.query(shapely.Point(E.xz(*p, lado)), "intersects"): tira[P[i][0]]["b"].add(P[i][1])
            # nada de prédio em pista ou calçada, nem de transversal
            inteiro = ring; ring = apara(E, L, ring, veda)
            if ring is None: print("lote todo na rua:", nome, lado, at or L["ret"]); continue
            if ring is not inteiro: cortes.append((lado, L.get("ret") or at, round(1 - shapely.Polygon(ring).area / shapely.Polygon(inteiro).area, 2)))
            # frente = a maior parede virada para a rua
            def fachada(ring, lat=None):
                cen = np.mean(ring, 0); s = E.L.project(shapely.Point(cen)); w = np.roll(ring, -1, 0) - ring; l = np.hypot(*w.T); N = np.c_[w[:, 1], -w[:, 0]] / np.maximum(l, .01)[:, None]; m = (np.roll(ring, -1, 0) + ring) / 2
                N *= np.where([shapely.Polygon(ring).buffer(-.01).contains(shapely.Point(a + b * .1)) for a, b in zip(m, N)], -1, 1)[:, None]; rumo = (E.xz(s, 0, lado) - E.xz(s, 10, lado) if lat is None else (E.xz(s + 5, 0) - E.xz(s - 5, 0)) * (1 if lat == "S" else -1)) / 10
                nota = np.where((N * rumo).sum(1) > .75, l + (m * rumo).sum(1) * .3, -1e9); f = int(nota.argmax()); return cen, m[f], N[f], l[f]
            cen, fx, fn, fw = fachada(ring); k = fw / fachada(inteiro)[3] if ring is not inteiro else 1
            if k < .98 and L.get("f"): L = {**L, "f": encolhe(L["f"], k)}
            if len(ring) != 4 and L.get("hip"): L = {**L, "hip": 0}
            q = np.array([fx + np.array([-fn[1], fn[0]]) * fw * t + fn * 1.5 for t in (-.45, 0, .45)]); y = float(np.median(chao(*q.T))) + .14 + L.get("sobe", 0); y = max(y, float(np.median(frontal(*q.T))) + .14) if L.get("sobe", 0) >= 0 else y
            b0 = alvo[3] if alvo else [2, 0, 5, 0, SEED, None]; h = L.get("h", b0[2]); telhado = any(q[0] == "gab" and q[1] == 0 and abs(q[2] - h) < .3 for q in L.get("f", [])); novo = [L.get("k", (4 if telhado else 2) if L.get("cega", True) else b0[0]), round(y, 2), h, L.get("hip", 0), L.get("seed", SEED if L.get("cega", True) else b0[4]), R(ring), L.get("cor", b0[6] if len(b0) > 6 and b0[6] is not None else 0xf0eee8)]
            if (fd := y - float(chao(*np.array(ring).T).min())) > 2.4: novo += [None] * (7 - len(novo)) + [round(fd + 1, 1)]     # fundação até o terreno de trás
            if L.get("some"): novo = None
            if novo and L.get("base"): m = L["base"]; poe[chave(*cen)]["b"].append([2, novo[1], m, 0, SEED, novo[5], L.get("cbase", novo[6])]); novo[1] = round(novo[1] + m, 2); novo[2] = h - m      # torre sobre embasamento cego: varanda não atravessa letreiro
            if novo: poe[chave(*cen)]["b"].append(novo); novos.append(shapely.Polygon(ring))
            sm = E.L.project(shapely.Point(fx)); dm = shapely.Point(fx).distance(E.L); frentes.append((lado, sm - fw / 2, sm + fw / 2, dm, L))
            fundo = dm - beira[lado](sm) - .3
            if L.get("f"): L = {**L, "f": [[*q[:5], round(min(q[5], fundo), 2)] if q[0] == "vg" else q for q in L["f"] if q[0] != "vg" or min(q[5], fundo) - q[4] > 2.5]}      # vaga não passa por cima da calçada
            if L.get("f"): grupo(sm)["l"].append([*R(fx), round(y, 2), *np.round(fn, 4).tolist(), round(fw, 2), L["f"]])
            for q, f in L.get("lat", {}).items(): _, x, u, w = fachada(ring, q); grupo(sm)["l"].append([*R(x), round(y, 2), *np.round(u, 4).tolist(), round(w, 2), f])     # fachada lateral de esquina
            n[nome] = n.get(nome, 0) + 1
        # ---- prédio de contorno livre (x, z do satélite), fora da grade da rua: fachada em web/js/andromeda.js
        perto_ = {chave(x, z) for r, *_ in getattr(V, "MASSA", []) for x, z in r} | {chave(x, z) for r in getattr(V, "LIMPA", []) for x, z in r}; Q = [(k, i, pol(b[5]), b) for k in perto_ if k in chunks for i, b in enumerate(chunks[k].get("b", [])) if len(b[5]) > 5]
        for r, h, cor in getattr(V, "MASSA", []):
            g = shapely.Polygon(r); q = shapely.get_coordinates(g.segmentize(6)); poe[chave(*np.mean(r, 0))]["b"].append([2, round(float(np.median(chao(*q.T))) + .14, 2), h, 0, SEED, R(r), cor]); novos.append(g)
            for k, i, p, b in Q:
                if p.intersection(g).area > .3 * min(p.area, g.area): tira[k]["b"].add(i)
        for r in getattr(V, "LIMPA", []):                       # carro e toldo que o mapa leu como casinha
            for k, i, p, b in Q:
                if b[2] <= 7 and shapely.Polygon(r).contains(p.centroid): tira[k]["b"].add(i)
        for x, z in getattr(V, "SEM_PLACA", []):
            k = chave(x, z); tira[k]["sg"] |= {i for i, s in enumerate(chunks[k].get("sg", [])) if abs(s[0] - x) + abs(s[2] - z) < 2}
        # ---- vão estreito entre dois lotes vizinhos é fechado por um corpo cego recuado; passagem vista na foto vai em ABERTO, vão largo em EMENDA
        emenda = [("O" if l == "O" else "L", s0, s1, d0, h, cor) for l, s0, s1, d0, h, cor in getattr(V, "EMENDA", [])]; nf = []
        for l in "LO":
            Q = sorted(((a, b, d, L) for l_, a, b, d, L in frentes if l_ == l and d < 34 and not L.get("some")), key=lambda q: q[0]); ant = None
            for q in Q:
                if ant and .08 < q[0] - ant[1] < 4.6:
                    g0, g1, A_, B_ = ant[1], q[0], ant[3], q[3]; murado = sum(max(0, min(g1, max(m[1], m[2])) - max(g0, min(m[1], m[2]))) for m in V.MUROS if m[0] == l) > .5 * (g1 - g0)
                    um = [M for M in (A_, B_) if M.get("k") != 1]
                    if um and not murado and not any(x[0] == l and g0 - .5 < x[1] < g1 + .5 for x in getattr(V, "ABERTO", [])) and not any(x[0] == l and x[1] < g1 and x[2] > g0 for x in emenda):
                        M = min(um, key=lambda M: M.get("h", 5)); emenda.append((l, g0, g1, max(ant[2], q[2]) + .15, 2.4 if A_.get("hip") or B_.get("hip") else M.get("h", 5) - .1, M.get("cor", 0xf0eee8)))
                if not ant or q[1] > ant[1]: ant = q
        for l, s0, s1, d0, h, cor in emenda:
            g = shapely.Polygon(E.ret(l, s0 - .35, s1 + .35, d0, d0 + 9)).difference(veda); g = max(partes(g), key=lambda x: x.area, default=None)
            if g is None or g.area < .3 or shapely.Point(E.xz((s0 + s1) / 2, d0 + .5, l)).distance(g) > 1.5: nf.append((l, round(s0, 1), round(s1, 1))); continue
            ring = shapely.get_coordinates(g)[:-1]; f0 = E.xz((s0 + s1) / 2, d0 - 1, l); poe[chave(*np.mean(ring, 0))]["b"].append([2, round(float(frontal([f0[0]], [f0[1]])[0]) + .14, 2), round(h, 2), 0, SEED, R(ring), cor]); novos.append(g)
        n[nome + " vãos fechados"], n[nome + " vãos na rua"] = len(emenda) - len(nf), nf
        V.frentes, V.pista = frentes, pista                     # para data/vias/defeitos.py
        calcs = shapely.union_all(calc).buffer(-.2); shapely.prepare(calcs)
        saem = {(k, i) for k in tira for i in tira[k]["b"]}; fica = shapely.union_all([p[2] for p in P if (p[0], p[1]) not in saem] + novos); foi = shapely.union_all([p[2] for p in P if (p[0], p[1]) in saem]).buffer(2.5)
        alta = shapely.union_all([shapely.Polygon(E.ret(l, a, b, d[1], d[0])).buffer(.1) for l, a, b, _, *d in V.PISO if len(d) > 1]); shapely.prepare(alta); pe = alta.buffer(8, join_style="mitre"); cota = lambda x, z: frontal(x, z) + .12 + .68 * shapely.contains_xy(alta, x, z)     # PISO com início próprio: pista mais alta que o terreno, a calçada sobe até a guia
        # ---- muros, grades e cercas: seguem a beira da calçada
        for lado, s0, s1, tipo, h, cor, *x in V.MUROS:
            cor2, off, d1 = x + [None] * (3 - len(x)); off = .15 if off is None else off
            S = np.linspace(s0, s1, max(2, int(np.ceil(abs(s1 - s0) / 4)) + 1)); recua = lambda s, d: next((p for p in (E.xz(s, d + e, lado) for e in np.arange(0, 4, .2)) if pista.distance(shapely.Point(p)) > .05), E.xz(s, d, lado))     # encostou na pista: recua até sair dela
            q = [recua(s, beira[lado](s) + off) for s in S] if d1 is None else [recua(s0, beira[lado](s0) + off), recua(s0, (beira[lado](s0) + d1) / 2), E.xz(s0, d1, lado)]
            solto = [pista.intersection(shapely.LineString(w)).length < 1.2 and (d1 is None or calcs.intersection(shapely.LineString(w)).length < .6) for w in zip(q, q[1:])]; ini = 0     # muro não atravessa pista: o vão que cruza sai
            for i in [i for i, v in enumerate(solto) if not v] + [len(solto)]:
                if i > ini and not (tipo == "q" and d1 is None and np.hypot(*(np.array(q[i]) - q[ini])) < 1.2 < s1 - s0): p = np.array(q[ini:i + 1]); grupo((s0 + s1) / 2)["m"].append([tipo, h, cor, cor2, *R(np.c_[p[:, 0], frontal(*p.T) + .1 + .68 * (tipo == "q") * shapely.contains_xy(pe, *p.T), p[:, 1]])])
                ini = i + 1
            if not all(solto): n["muros cortados"] = n.get("muros cortados", []) + [(nome, lado, s0, s1, solto.count(False), len(solto))]
        # ---- piso da frente: calçada de concreto da guia até a fachada, menos onde é jardim
        A = {}; vao = []                                        # vão entre lotes vizinhos é piso, não grama (jardim visto na foto vai em JARDIM)
        for l in "LO":
            Q = sorted((a, b, d, i, L) for i, (l_, a, b, d, L) in enumerate(frentes) if l_ == l and d < 42)
            for a, b, d, _, L in Q:
                prox = min((q for q in Q if q[0] > b - .1), default=None); cobre = any(q[0] < b + .1 and q[1] > b + .3 for q in Q)
                if prox and not cobre and prox[0] - b < 14.2 and pista.intersection(shapely.LineString([E.xz((b + prox[0]) / 2, 12, l), E.xz((b + prox[0]) / 2, 24, l)])).length < 1: vao.append((l, b - .3, prox[0] + .3, 2, 48))     # até o que houver atrás; mato visto na foto vai em JARDIM
                elif not cobre and L.get("piso", 2) is not None: vao.append((l, b - .3, min(b + 7, prox[0] if prox else E.n), 2, d + 14))      # ponta de quadra: piso até a calçada da esquina
                if L.get("piso", 2) is not None and not any(q[1] > a - 9 and q[0] < a - .1 for q in Q): vao.append((l, max(a - 7, 0), a + .3, 2, d + 14))
        for lado, s0, s1, tipo, *d in V.PISO + vao + [(l, a, b, L.get("piso", 2), d + .4) for l, a, b, d, L in frentes if L.get("piso", 2) is not None]:
            S = np.linspace(s0, s1, max(2, int(abs(s1 - s0) / 3) + 1)); d1 = d[0] if d else None; r = [E.xz(s, d[1] if len(d) > 1 else max(beira[lado](s) - 1.2, 1), lado) for s in S] + [E.xz(s, d1 or beira[lado](s) + 6, lado) for s in S[::-1]]; A.setdefault(tipo, []).append(shapely.make_valid(shapely.Polygon(r)))
        for tipo, r in getattr(V, "CHAO", []): A.setdefault(tipo, []).append(shapely.make_valid(shapely.Polygon(r)))     # pátio de contorno livre (x, z)
        for lado, s, d in getattr(V, "SEM_RUA", []): A.setdefault(2, []).append(shapely.Polygon(E.ret(lado, s - 6, s + 6, d, 1)))     # boca da viela tirada vira calçada
        furos = [q for g in partes(rua.buffer(.15)) for r in g.interiors if (q := shapely.Polygon(r).buffer(.17)).area < 4]; A.setdefault(2, []).extend(furos); n[nome + ' furos na calçada'] = len(furos)     # lasca de grama no meio da calçada
        feito = duro.union(fica).union(shapely.union_all([shapely.Polygon(E.ret(l, *r)) for l, *r in V.JARDIM])).buffer(.02); areas = {}
        for tipo in sorted(A, reverse=True): areas[tipo] = shapely.union_all(A[tipo]).difference(feito).buffer(-.05).buffer(.05); feito = feito.union(areas[tipo])
        u = shapely.union_all(list(areas.values())); areas[2] = areas.get(2, shapely.Polygon()).union(u.buffer(1.7, join_style="mitre").buffer(-1.7, join_style="mitre").difference(feito).buffer(-.05).buffer(.05))     # tirinha de grama entre lotes vizinhos vira calçada
        for lado, s, d in getattr(V, "SEM_RUA", []): areas[2] = areas[2].union(shapely.Polygon(E.ret(lado, s - 4.2, s + 2.4, d, 10.9)).difference(pista))     # entra por baixo da calçada: sem filete de grama na emenda
        baixo = [g for g in [shapely.Polygon(E.ret(l, *r)) for l, *r in V.JARDIM] + [shapely.Polygon(E.ret(l, a, b, max(beira[l]((a + b) / 2) - .6, 1), d + .3)) for l, a, b, d, L in frentes if L.get("piso", 2) is None and d - beira[l]((a + b) / 2) > .5] if (q := shapely.get_coordinates(g.segmentize(4)).T).size and (frontal(*q) - chao(*q)).max() > .5]
        if baixo: areas[6] = shapely.union_all(baixo).difference(shapely.union_all([duro, fica, *areas.values()]).buffer(.02)).buffer(-.05).buffer(.05)     # gramado que a rua em aterro deixaria num buraco: sobe junto
        por, ar = {}, {}
        for tipo, g in areas.items():
            for p in partes(g):
                for t in tris(p):
                    por.setdefault(chave(*t.mean(0)), []).append((tipo, t))
                    r = [tuple(q) for q in np.round(t, 2).tolist()]
                    for a, b in zip(r, r[1:] + r[:1]): e = tuple(sorted((a, b))); ar[e] = ar.get(e, 0) + 1
        for k, Q in por.items():
            c = chunks[k]; pv, pi, pe = c.setdefault("pv", []), c.setdefault("pi", []), c.setdefault("pe", []); c.setdefault("rp", {}).setdefault("p", [len(pv), len(pi), len(pe)]); m = len(pv) // 3; pk = c["pk"] if isinstance(c.get("pk"), list) else [0] * m; q = np.concatenate([t for _, t in Q])
            pv += np.round(np.c_[q[:, 0], cota(*q.T), q[:, 1]], 2).ravel().tolist(); pi += list(range(m, m + len(q))); pk += [4 if t == 2 else t for t, _ in Q for _ in range(3)]; c["pk"] = pk
            if e := [q for q, s in ar.items() if s == 1 and chave((q[0][0] + q[1][0]) / 2, (q[0][1] + q[1][1]) / 2) == k]: e = np.array(e); a, b = e[:, 0], e[:, 1]; pe += np.round(np.c_[a[:, 0], cota(*a.T), a[:, 1], chao(*a.T) - .3, b[:, 0], cota(*b.T), b[:, 1], chao(*b.T) - .3], 2).ravel().tolist()
        # ---- árvores: saem as que caíram em prédio novo ou na frente das lojas; entram as da foto
        faixa = shapely.union_all([shapely.ops.substring(E.L, *f).buffer(getattr(V, "FAIXA", 13), cap_style="flat") for f in V.SEM_FILEIRA] + [shapely.Polygon(E.ret(*q)) for q in getattr(V, "SEM_ARVORE", [])] + [shapely.Polygon()]).difference(E.L.buffer(getattr(V, "MEIO", 0)))   # MEIO: meia largura do canteiro central, que mantém as suas árvores; fileiras automáticas de rua: aqui só valem as árvores vistas na foto
        tapa = shapely.union_all([p.buffer(1) for p in novos] + [areas[t] for t in areas if t in (0, 3)] + [shapely.Polygon(E.ret(l, a, b, max(beira[l]((a + b) / 2) - .2, 1), max(d, beira[l]((a + b) / 2)))) for l, a, b, d, L in frentes if L.get("piso", 2) is not None and d > beira[l]((a + b) / 2)]); nt = 0
        nossos = shapely.union_all(novos).buffer(2.5); shapely.prepare(nossos)
        for k in viz:
            t = np.array(chunks[k].get("t", []), float).reshape(-1, 5); i = np.nonzero(shapely.contains_xy(tapa, t[:, 0], t[:, 2]) | shapely.contains_xy(faixa, t[:, 0], t[:, 2]))[0]; i = np.union1d(i, np.nonzero(shapely.contains_xy(pista.buffer(.35), t[:, 0], t[:, 2]) & shapely.contains_xy(zona, t[:, 0], t[:, 2]))[0]); tira[k]["t"] |= set(i.tolist()); nt += len(i)
            for i, s in enumerate(chunks[k].get("sg", [])):
                if s[6] == 0 and nossos.contains(q := shapely.Point(s[0], s[2])) and q.distance(E.L) < 22: tira[k]["sg"].add(i)     # letreiro antigo na lateral de prédio refeito
                if s[6] in (0, 5, 7) and foi.contains(q := shapely.Point(s[0], s[2])) and fica.distance(q) > 2.5: tira[k]["sg"].add(i)     # placa de prédio que saiu
                if s[6] in (0, 5, 7) and any(a - 1.5 < sm < b + 1.5 and l == lado and dd < d + 9 for sm, dd, lado in [(E.L.project(shapely.Point(s[0], s[2])), shapely.Point(s[0], s[2]).distance(E.L), "L" if np.dot(np.array([s[0], s[2]]) - E.xz(E.L.project(shapely.Point(s[0], s[2])), 0), E.xz(E.L.project(shapely.Point(s[0], s[2])), 1) - E.xz(E.L.project(shapely.Point(s[0], s[2])), 0)) > 0 else "O")] if dd < 34 for l, a, b, d, L in frentes): tira[k]["sg"].add(i)
        noalto = lambda x, z, g=shapely.union_all(list(areas.values())): shapely.contains_xy(g, x, z)     # em cima do piso novo
        for lado, s, d, alt, copa in V.ARVORES:
            livre = next(((s + q, u) for q in sorted(range(-20, 21), key=abs) for u in ([d] if d else [beira[lado](s + q) - 1.9, beira[lado](s + q) - 1, beira[lado](s + q) + .9]) if pista.distance(p := shapely.Point(E.xz(s + q, u, lado))) > .8 and fica.distance(p) > .8), None)
            if not livre: n["árvores sem lugar"] = n.get("árvores sem lugar", []) + [(nome, lado, s)]; continue
            x, z = E.xz(*livre, lado); poe[chave(x, z)]["t"].append([round(x, 1), round(float((frontal if noalto(x, z) else chao)([x], [z])[0]), 1), round(z, 1), alt, copa])
        for lado, s, d, alt in V.PALMAS: x, z = E.xz(s, d, lado); grupo(s)["p"] += [*np.round([x, float((frontal if noalto(x, z) else chao)([x], [z])[0]) + .1, z], 2).tolist(), alt]
        for i, g in sorted(G.items()): x, z = E.xz(min(i * TRECHO + TRECHO / 2, E.n), 0); J.append([round(x, 1), round(float(chao([x], [z])[0]), 1), round(z, 1), g])
        n[nome + " aparados"] = cortes; n[nome + " prédios fora"] = len(saem); n["árvores fora"] = nt; n["sem prédio"] = fora; n["piso m²"] = {t: round(g.area) for t, g in areas.items()}
    # ---- troca nas listas, guardando o que saiu no lugar em que estava
    for k in chunks:
        c = chunks[k]
        if not any(tira[k].values()) and not any(poe[k].values()) and "rp" not in c: continue
        r = c.pop("rp", {}); r = {q: v for q, v in r.items() if v}; r.setdefault("p", [len(c.get("pv", [])), len(c.get("pi", [])), len(c.get("pe", []))])
        for q, passo in (("b", 1), ("t", 5), ("sg", 1), ("r", 1)):
            v = c.get(q, []); v = [v[i:i + passo] for i in range(0, len(v), passo)] if passo > 1 else v; r[q] = [len(poe[k][q]), [[i, v[i]] for i in sorted(tira[k][q])]]; v = [o for i, o in enumerate(v) if i not in tira[k][q]] + poe[k][q]
            if v or q in c: c[q] = [x for o in v for x in o] if passo > 1 else v
        c["rp"] = r
    aplica.J = J; return n


def _faz(limpa):                                                # num processo só dele: aplica sobre o que está gravado, ou sobre o original já desfeito
    O = SAIDA.parent; meta = json.loads((O / "meta.json").read_text(encoding="utf-8")); H = (np.fromfile(O / "height.bin", "<u2").astype(np.float32) * meta["hscale"] + meta["hmin"]).reshape(meta["nz"], meta["nx"]); perto = set()
    for v in VIAS:
        for x, z in shapely.get_coordinates(shapely.LineString(importlib.import_module("vias." + v).EIXO).segmentize(20)): perto |= {f"{int((x + a - meta['gx0']) // meta['ch'])}_{int((z + b - meta['gz0']) // meta['ch'])}" for a in (-80, 80) for b in (-80, 80)}
        m = importlib.import_module("vias." + v)
        for r in [q[0] for q in getattr(m, "MASSA", [])] + getattr(m, "LIMPA", []): perto |= {f"{int((x - meta['gx0']) // meta['ch'])}_{int((z - meta['gz0']) // meta['ch'])}" for x, z in r}
    c = {k: json.loads((O / f"chunks/{k}.json").read_text(encoding="utf-8")) for k in sorted(perto)}; S = lambda q: json.dumps({k: {a: b for a, b in v.items() if b} for k, v in q.items()}, sort_keys=True)
    if limpa: desfaz(c)
    antes = S(c) if limpa else None; r = aplica(c, H, meta); txt = {k: json.dumps(v, separators=(",", ":")) for k, v in c.items()}; J = aplica.J; desfaz(c)
    return txt, J, r, antes, S(c)


if __name__ == "__main__":
    from concurrent.futures import ProcessPoolExecutor
    with ProcessPoolExecutor(2) as ex: (txt, J, r, _, d1), (txt2, *_, antes, d2) = ex.map(_faz, (False, True))      # refazer = desfazer + aplicar, então os dois têm de sair iguais
    igual = lambda t: {k: {a: b for a, b in json.loads(v).items() if b} for k, v in t.items()}
    assert d1 == antes and d2 == antes, "desfaz não volta ao original"; assert igual(txt) == igual(txt2), "não é idempotente"
    if "--grava" in sys.argv:
        for k, v in txt.items(): (SAIDA.parent / f"chunks/{k}.json").write_text(v, encoding="utf-8")
        SAIDA.write_text(json.dumps(J, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print("ok", r, SAIDA.stat().st_size if SAIDA.exists() else "")
