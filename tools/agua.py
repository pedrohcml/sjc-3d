# leitos de rios, córregos e lagos (executado dentro do build.py, depois do talude das ruas)
# Overture water: linhas (córrego/rio/canal) viram vala trapezoidal com fundo plano; polígonos (Paraíba, lagos) são
# escavados abaixo do nível d'água. A grade é de 10 m: o fundo plano tem pelo menos ~8 m de meia largura para a
# lâmina d'água (desenhada no cliente a partir de water.json) nunca ficar sob o terreno interpolado.
# Nós sob pista de chão ficam (bueiro: a rua passa por cima); ponte não entra em RSAMP, então o rio passa por baixo.
AGUA = {"rib": [], "pol": []}
_H0 = H.copy()
_prot = near & (ND <= 2.0) | _VAOP
# faixa de grama plana ao lado da pista (~3 m + folga da grade) e talude íngreme 3:1; antes do talude cair para a água (como na Jorge Zarur)
_FL = np.where(near, NY - 0.3 - np.maximum(ND - 8.0, 0) * 3.0, -np.inf).astype(np.float32)
_r1 = lambda v: round(float(v), 1)


def _g0(x, z):                                       # terreno antes da escavação (bilinear, como ground)
    fx = np.clip((np.asarray(x) - GX0) / CELL, 0, NX - 1.001); fz = np.clip((np.asarray(z) - GZ0) / CELL, 0, NZ - 1.001)
    i, j = fx.astype(int), fz.astype(int); u, v = fx - i, fz - j
    return (_H0[j, i] * (1 - u) + _H0[j, i + 1] * u) * (1 - v) + (_H0[j + 1, i] * (1 - u) + _H0[j + 1, i + 1] * u) * v


def _rmin(a, k):                                     # mínimo móvel 1D (janela 2k+1)
    p = np.pad(a, k, mode="edge")
    return np.min(np.lib.stride_tricks.sliding_window_view(p, 2 * k + 1), axis=1)


_POL, _LIN = [], []
_LEITO = [(proj(shapely.box(min(c[1], c[3]), min(c[0], c[2]), max(c[1], c[3]), max(c[0], c[2]))), _v["prof"], _v["meia_largura"], _v["meia_largura_topo"])
          for _v in VIAS if "leito" in _v for c in [_v["leito"]]]
# córregos canalizados sob o asfalto (vias.json "canalizado": [lat0, lon0, lat1, lon1], conferidos no Street View)
_CANAL = shapely.union_all([proj(shapely.box(min(c[1], c[3]), min(c[0], c[2]), max(c[1], c[3]), max(c[0], c[2])))
                            for c in (_v["canalizado"] for _v in VIAS if "canalizado" in _v)])
_GB = shapely.box(GX0 + 20, GZ0 + 20, GX1 - 20, GZ1 - 20)
for g, sub, cls, nm, lvl, inter in geoms(f"""select geometry, subtype, class, names.primary, level, is_intermittent from '{RAW}/water.parquet'
        where geometry is not null and class not in ('swimming_pool', 'wastewater', 'spring', 'waterfall')"""):
    for q in getattr(g, "geoms", [g]):
      q = proj(q)
      if not AREA_BUF.intersects(q):
          continue
      for p in getattr(q.intersection(_GB), "geoms", [q.intersection(_GB)]):   # fora da grade não há como escavar
        if p.geom_type == "Polygon" and p.area >= 1500:
            _POL.append((p, cls))
        elif p.geom_type == "LineString" and (lvl or 0) >= 0 and p.length >= 30:
            for p2 in getattr(p.difference(_CANAL), "geoms", [p.difference(_CANAL)]):   # trecho canalizado (Street View) some
                if p2.geom_type == "LineString" and p2.length >= 30:
                    _LIN.append((p2, cls, nm or "", bool(inter)))
_RIO = shapely.union_all([p for p, c in _POL if c in ("river", "oxbow")]) if _POL else Polygon()
shapely.prepare(_RIO)

# ---- linhas: (profundidade sob a margem, meia largura da lâmina)
def _spec(cls, nm, inter):
    if "Vidoca" in nm or "Ribeirão" in nm:
        return 4.5, 3.0
    if cls == "river":
        return 4.0, 5.0
    if cls in ("canal", "drain", "ditch"):
        return 2.8, 1.6
    return (1.8, 0.8) if inter else (2.6, 1.3)

_lin = []
for ln, cls, nm, inter in _LIN:
    if _RIO.contains(ln.interpolate(0.5, normalized=True)):          # eixo do Paraíba: o polígono já cobre
        continue
    D, wb = _spec(cls, nm, inter)
    pts = np.array(ln.segmentize(4.0).coords)
    gc = _g0(pts[:, 0], pts[:, 1]); bank = _rmin(gc, 3)              # margem = mínimo em ~25 m (rua ao lado não ergue o leito)
    bed = bank - D
    if bed[0] < bed[-1]:                                             # escoa para o lado mais baixo; leito nunca sobe rio abaixo
        bed = np.minimum.accumulate(bed[::-1])[::-1]
    else:
        bed = np.minimum.accumulate(bed)
    bed = np.maximum(bed, np.minimum(bank, gc) - D - 1.5)            # MDE ruidoso: não cava vala além de ~1,5 m extra
    bed = np.maximum(bed, gc - D - 3.0)                              # encosta íngreme: no máx. D + 3 m abaixo do terreno local
    _sv = np.zeros(len(pts), bool)
    for _lv in _LEITO:                                               # seção vista no Street View (vias.json "leito")
        _in = shapely.contains_xy(_lv[0], pts[:, 0], pts[:, 1])
        if _in.any():
            bed = np.where(_in, gc - _lv[1], bed); _sv |= _in
    _lin.append((pts, bed, D, wb, _sv))

_nc, _RB = 0, []
for pts, bed, D, wb, _sv in _lin:
    flat, sl = wb + 0.5, 1.6
    R_ = flat + 14.2 + (D + 2) * sl
    k = int(math.ceil(R_ / CELL))
    oj_, oi_ = np.mgrid[-k:k + 1, -k:k + 1]; oj_, oi_ = oj_.ravel(), oi_.ravel()
    ci = np.rint((pts[:, 0] - GX0) / CELL).astype(int)[:, None] + oi_
    cj = np.rint((pts[:, 1] - GZ0) / CELL).astype(int)[:, None] + oj_
    ok = (ci >= 0) & (ci < NX) & (cj >= 0) & (cj < NZ)
    d = np.hypot(GX0 + ci * CELL - pts[:, 0:1], GZ0 + cj * CELL - pts[:, 1:2])
    ok &= d < R_
    # distância até a célula mais próxima entre as 4 que o nó toca: se alguma célula encosta na lâmina, o nó fica no
    # fundo (senão a interpolação da grade de 10 m sobe por cima da água e a margem fica serrilhada)
    d = d - CELL * (np.abs(GX0 + ci * CELL - pts[:, 0:1]) + np.abs(GZ0 + cj * CELL - pts[:, 1:2])) / np.maximum(d, 1e-6)
    # trecho conferido no Street View: o terreno fica no gramado; o cliente desenha a vala (AGUA["can"]) e recorta o terreno nela
    tgt = np.where(_sv[:, None], np.inf, np.broadcast_to(bed[:, None], ok.shape) + np.maximum(d - flat, 0) / sl)
    ci, cj, tgt, d = ci[ok], cj[ok], tgt[ok], d[ok]
    tgt = np.where(d > 0.3 * wb, np.maximum(tgt, _FL[cj, ci]), tgt)   # faixa ao lado da pista tem prioridade só cede onde a lâmina (30% da largura) precisa da célula
    keep = ~_prot[cj, ci]
    np.minimum.at(H, (cj[keep], ci[keep]), tgt[keep].astype(np.float32))
    _nc += int(keep.sum())
    _RB.append((pts, bed + 0.35, wb, _sv))
    for _run in np.split(np.nonzero(_sv)[0], np.nonzero(np.diff(np.nonzero(_sv)[0]) > 1)[0] + 1) if _sv.any() else []:
        if len(_run) >= 2:                                            # vala do Street View: eixo + seção (meia largura fundo/topo, prof.)
            _lv = next(l_ for l_ in _LEITO if l_[0].contains(shapely.Point(pts[_run[len(_run) // 2]])))
            AGUA.setdefault("can", []).append({"p": [_r1(v) for v in pts[_run].ravel()], "hb": _lv[2], "ht": _lv[3], "d": _lv[1]})

# ---- polígonos: rio (nível acompanha o vale) e lagos (nível único)
_np = 0
for p, cls in _POL:
    rio = cls in ("river", "oxbow")
    bw = 50.0 if rio else 30.0
    x0, z0, x1, z1 = p.bounds
    i0, i1 = max(0, int((x0 - bw - GX0) // CELL)), min(NX - 1, int((x1 + bw - GX0) // CELL) + 1)
    j0, j1 = max(0, int((z0 - bw - GZ0) // CELL)), min(NZ - 1, int((z1 + bw - GZ0) // CELL) + 1)
    if i1 <= i0 or j1 <= j0:
        continue
    XX, ZZ = X[j0:j1 + 1, i0:i1 + 1], Z[j0:j1 + 1, i0:i1 + 1]
    pb = p.buffer(14.5); shapely.prepare(pb)                         # nó de célula que toca a água fica no fundo
    ins = shapely.contains_xy(pb, XX, ZZ)
    if not ins.any():
        continue
    h0 = _H0[j0:j1 + 1, i0:i1 + 1]
    if rio:                                           # nível d'água: mínimo do MDE dentro do rio num raio de ~150 m
        wl = np.where(ins, h0, np.inf).astype(np.float32)
        for _ in range(15):
            for di_, dj_ in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                sh_ = np.full_like(wl, np.inf)
                sh_[max(dj_, 0):wl.shape[0] + min(dj_, 0), max(di_, 0):wl.shape[1] + min(di_, 0)] = \
                    wl[max(-dj_, 0):wl.shape[0] + min(-dj_, 0), max(-di_, 0):wl.shape[1] + min(-di_, 0)]
                wl = np.minimum(wl, sh_)
        wl = wl - 0.3
        fin = np.isfinite(wl)
        if not fin.all():
            wl = np.where(fin, wl, np.nanmin(np.where(fin, wl, np.nan)))
        bank, dep = 1.2, 2.5
    else:
        wl = np.full(h0.shape, float(np.percentile(h0[ins], 15)) - 0.2, np.float32)
        bank, dep = 0.6, 1.5
    dist = shapely.distance(p, shapely.points(XX.ravel(), ZZ.ravel())).reshape(XX.shape)
    tgt = np.where(ins, wl - dep, wl + bank + 0.45 * np.maximum(dist - 14.5, 0))
    tgt = np.maximum(tgt, h0 - dep - 4.0)                            # morro dentro/ao lado do polígono: não abre cânion
    tgt = np.where(dist > 0, np.maximum(tgt, _FL[j0:j1 + 1, i0:i1 + 1]), tgt)
    sub_ = H[j0:j1 + 1, i0:i1 + 1]
    m_ = (dist < bw) & ~_prot[j0:j1 + 1, i0:i1 + 1]
    sub_[m_] = np.minimum(sub_[m_], tgt[m_])
    _np += int(m_.sum())
    q = p.simplify(1.0)
    def _ring(c):
        c = np.array(c)[:-1]
        ii = np.clip(np.rint((c[:, 0] - GX0) / CELL).astype(int) - i0, 0, wl.shape[1] - 1)
        jj = np.clip(np.rint((c[:, 1] - GZ0) / CELL).astype(int) - j0, 0, wl.shape[0] - 1)
        return [_r1(v) for v in np.column_stack([c[:, 0], wl[jj, ii], c[:, 1]]).ravel()]
    AGUA["pol"].append({"o": _ring(q.exterior.coords), "h": [_ring(r.coords) for r in q.interiors]})

# lâmina dos córregos: só onde o terreno (pior canto da célula, como a malha triangulada) fica abaixo d'água;
# espremido entre pistas protegidas a lâmina estreita, e some onde nem 30% cabe (passa sob a pista)
def _hc(x, z):
    i = np.clip(((x - GX0) // CELL).astype(int), 0, NX - 2); j = np.clip(((z - GZ0) // CELL).astype(int), 0, NZ - 2)
    return np.maximum(np.maximum(H[j, i], H[j, i + 1]), np.maximum(H[j + 1, i], H[j + 1, i + 1]))
_cut = 0
for pts, y, wb, _sv in _RB:
    t = np.gradient(pts, axis=0); t /= np.maximum(np.hypot(t[:, 0], t[:, 1]), 1e-6)[:, None]
    nrm = np.column_stack([-t[:, 1], t[:, 0]])
    w = np.zeros(len(pts))
    for f in (0.3, 0.6, 1.0):
        ok = np.ones(len(pts), bool)
        for s_ in (-1, -0.5, 0, 0.5, 1):
            q = pts + nrm * (s_ * f * wb)
            ok &= _hc(q[:, 0], q[:, 1]) <= y - 0.05
        w = np.where(ok, f * wb, w)
    w = np.where(_sv, 0.0, w)                                       # vala do Street View: a lâmina vem com a malha da vala (cliente)
    sw = np.minimum(w[:-1], w[1:])                                  # largura de cada trecho entre dois pontos
    _cut += int((sw < wb).sum())
    k = 0
    while k < len(sw):
        e = k
        while e + 1 < len(sw) and sw[e + 1] == sw[k]:
            e += 1
        if sw[k] > 0:
            xyz = np.column_stack([pts[k:e + 2, 0], y[k:e + 2], pts[k:e + 2, 1]])
            AGUA["rib"].append([round(2 * float(sw[k]), 1)] + [_r1(v) for v in xyz.ravel()])
        k = e + 1
log("lâmina estreitada/cortada sob terreno (trechos)", _cut)

# árvores e postes não ficam dentro d'água (filtro na saída, depois das árvores)
_AGUA_GEO = shapely.union_all([shapely.LineString(np.array(r[1:]).reshape(-1, 3)[:, [0, 2]]).buffer(r[0] / 2 + 1.5) for r in AGUA["rib"]]
                              + [p for p, c in _POL])
shapely.prepare(_AGUA_GEO)
_dd = _H0 - H
for _t in (6, 10, 20):
    _jj, _ii = np.nonzero(_dd > _t)
    log(f"  escavação > {_t} m:", len(_jj), [tuple(np.round(to_lonlat(GX0 + _ii[k] * CELL, GZ0 + _jj[k] * CELL), 5)) for k in range(0, len(_jj), max(1, len(_jj) // 4))][:4])
log("água: córregos", len(AGUA["rib"]), "polígonos", len(AGUA["pol"]), "nós escavados", _nc + _np,
    "aprof. máx", round(float(np.max(_H0 - H)), 1))
