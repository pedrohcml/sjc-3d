"""Read-only audit of bridges/roads/sidewalks/terrain in built chunk data.
Usage: python tools/audit_pontes.py [data_dir]   (default: <project>/web/data)
"""
import json, sys, time, glob, os
from collections import defaultdict
import numpy as np
import shapely
from shapely import STRtree

T0 = time.time()
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'web', 'data')
CLS = ["motorway", "trunk", "primary", "secondary", "tertiary", "residential", "unclassified",
       "living_street", "service", "pedestrian", "footway", "cycleway", "path", "track", "steps", "unknown", "rail"]
DRIVE = set(range(9)) | {15}

meta = json.load(open(os.path.join(DATA, 'meta.json'), encoding='utf-8'))
NAMES = meta.get('names') or []
H = np.fromfile(os.path.join(DATA, 'height.bin'), '<u2').astype(np.float32).reshape(meta['nz'], meta['nx'])
H = H * meta['hscale'] + meta['hmin']
CELL, GX0, GZ0 = meta['cell'], meta['gx0'], meta['gz0']


def terrain(x, z):
    fi = np.clip((np.asarray(x) - GX0) / CELL, 0, meta['nx'] - 1.001)
    fj = np.clip((np.asarray(z) - GZ0) / CELL, 0, meta['nz'] - 1.001)
    i, j = fi.astype(int), fj.astype(int)
    u, v = fi - i, fj - j
    return (H[j, i] * (1 - u) * (1 - v) + H[j, i + 1] * u * (1 - v)
            + H[j + 1, i] * (1 - u) * v + H[j + 1, i + 1] * u * v)


def ll(x, z):
    return f"{-z / 110574 - 23.20:.5f},{x / 102352 - 45.88:.5f}"


def nm(nid):
    return NAMES[nid] if 0 <= nid < len(NAMES) else '-'


def worst(items, k=15, cell=60.0):
    """items: (score, x, z, text); best per `cell` m square, top k by score."""
    seen, out = set(), []
    for s, x, z, t in sorted(items, key=lambda a: -a[0]):
        key = (int(x // cell), int(z // cell))
        if key in seen:
            continue
        seen.add(key)
        out.append(f"    {ll(x, z)}  {t}")
        if len(out) == k:
            break
    return out


# ---------------- load ----------------
recs, swv_all, swi_all, nv = [], [], [], 0
for f in glob.glob(os.path.join(DATA, 'chunks', '*.json')):
    d = json.load(open(f, encoding='utf-8'))
    for cls, w, fl, nid, xyz, *_x in d.get('r', []):
        if cls in DRIVE and len(xyz) >= 6:
            recs.append((cls, w, fl, nid, np.asarray(xyz, float).reshape(-1, 3)))
    if d.get('swv'):
        v = np.asarray(d['swv'], np.float32).reshape(-1, 3)
        swv_all.append(v)
        swi_all.append(np.asarray(d['swi'], np.int64).reshape(-1, 3) + nv)
        nv += len(v)
SWV = np.concatenate(swv_all) if swv_all else np.zeros((0, 3))
SWI = np.concatenate(swi_all) if swi_all else np.zeros((0, 3), int)
NR = len(recs)
W = np.array([r[1] for r in recs], float)
BR = np.array([bool(r[2] & 1) for r in recs])
_A = np.concatenate([r[4] for r in recs])
_I = np.concatenate([np.full(len(r[4]), k) for k, r in enumerate(recs)])
lines2d = shapely.linestrings(_A[:, [0, 2]], indices=_I)
lines3d = shapely.linestrings(_A[:, [0, 2, 1]], indices=_I)  # Z = y (up)
bidx = np.flatnonzero(BR)
btree = STRtree(lines2d[bidx])
print(f"loaded {NR} drivable records ({len(bidx)} bridge), {len(SWI)} sidewalk tris in {time.time() - T0:.1f}s")

# per-point arrays
P = np.concatenate([r[4] for r in recs])
RID = np.concatenate([np.full(len(r[4]), k) for k, r in enumerate(recs)])
pts2 = shapely.points(P[:, 0], P[:, 2])
bi, bd = btree.query_nearest(pts2, max_distance=150, return_distance=True, all_matches=False)
DB = np.full(len(P), np.inf)   # distance to nearest bridge centreline
DBW = np.zeros(len(P))         # that bridge's width
DB[bi[0]] = bd
DBW[bi[0]] = W[bidx[bi[1]]]
rec_near60 = np.zeros(NR, bool)
np.logical_or.at(rec_near60, RID, DB <= 60)

# ---------------- 1. BURIED ----------------
TER = terrain(P[:, 0], P[:, 2])
exc = TER - P[:, 1]
bur = (exc > 0.5) & ~BR[RID] & ~(DB <= DBW / 2 + 3)
runs = []
off = np.concatenate([[0], np.cumsum([len(r[4]) for r in recs])])
for k in np.unique(RID[bur]):
    m = bur[off[k]:off[k + 1]]
    e = exc[off[k]:off[k + 1]]
    idx = np.flatnonzero(m)
    for g in np.split(idx, np.flatnonzero(np.diff(idx) > 1) + 1):
        j = g[np.argmax(e[g])] + off[k]
        runs.append((exc[j], P[j, 0], P[j, 2],
                     f"excess {exc[j]:.2f} m, {len(g)} pts, {CLS[recs[k][0]]} '{nm(recs[k][3])}'"))
print(f"\n1. BURIED (terrain > road+0.5 m, non-bridge, >3 m from bridge deck): {bur.sum()} points in {len(runs)} runs")
print("\n".join(worst(runs)))

# ---------------- 2/3. ROUGH + STEEP ----------------
def thin(p):
    """drop points closer than 2 m to previous kept point (seam slivers make noisy grades)."""
    keep = [0]
    for i in range(1, len(p)):
        if np.hypot(*(p[i, [0, 2]] - p[keep[-1], [0, 2]])) >= 2.0 or i == len(p) - 1:
            keep.append(i)
    if len(keep) > 2 and np.hypot(*(p[keep[-1], [0, 2]] - p[keep[-2], [0, 2]])) < 2.0:
        keep.pop(-2)
    return p[keep]


def cat(k):
    return 'bridge' if BR[k] else ('near' if rec_near60[k] else 'other')


kinks = defaultdict(list)
steep = []
thinned = []
for k, r in enumerate(recs):
    p = thin(r[4])
    thinned.append(p)
    if len(p) < 2:
        continue
    L = np.hypot(np.diff(p[:, 0]), np.diff(p[:, 2]))
    L[L < 1e-6] = 1e-6
    g = np.diff(p[:, 1]) / L
    if len(g) > 1:
        dg = np.abs(np.diff(g))
        for i in np.flatnonzero(dg > 0.03):
            kinks[cat(k)].append((dg[i], p[i + 1, 0], p[i + 1, 2],
                                  f"grade change {dg[i] * 100:.1f}% ({g[i] * 100:.1f}->{g[i + 1] * 100:.1f}), {CLS[r[0]]} '{nm(r[3])}'"))
    # steep within 150 m of bridge: use original point distances at segment endpoints
    mx, mz = (p[1:, 0] + p[:-1, 0]) / 2, (p[1:, 2] + p[:-1, 2]) / 2
    for i in np.flatnonzero(np.abs(g) > 0.07):
        steep.append((abs(g[i]), mx[i], mz[i], k, f"grade {g[i] * 100:.1f}%, {'BRIDGE ' if BR[k] else ''}{CLS[r[0]]} '{nm(r[3])}'"))
if steep:
    sp = shapely.points([s[1] for s in steep], [s[2] for s in steep])
    near = np.zeros(len(steep), bool)
    near[np.unique(btree.query(sp, predicate='dwithin', distance=150)[0])] = True
    steep = [s[:3] + (s[4],) for s, n in zip(steep, near) if n]

# junctions between records
ends = []  # (rec, which) which 0=start 1=end
for k, p in enumerate(thinned):
    if len(p) >= 2:
        ends += [(k, 0), (k, 1)]
E = np.array([thinned[k][0 if w == 0 else -1] for k, w in ends])
et = STRtree(shapely.points(E[:, 0], E[:, 2]))
a, b = et.query(shapely.points(E[:, 0], E[:, 2]), predicate='dwithin', distance=0.5)
deg = np.bincount(a, minlength=len(E))  # includes self
steps = defaultdict(list)
jk = defaultdict(list)
for i, j in zip(a, b):
    if i >= j or ends[i][0] == ends[j][0]:
        continue
    (ka, wa), (kb, wb) = ends[i], ends[j]
    c = 'bridge' if (BR[ka] or BR[kb]) else ('near' if rec_near60[ka] or rec_near60[kb] else 'other')
    dy = abs(E[i, 1] - E[j, 1])
    txt = f"'{nm(recs[ka][3])}' / '{nm(recs[kb][3])}'"
    if dy > 0.25:
        steps[c].append((dy, E[i, 0], E[i, 2], f"step {dy:.2f} m, {txt}"))
    if deg[i] == 2 and deg[j] == 2:  # plain continuation: grade kink across seam
        pa = thinned[ka] if wa == 1 else thinned[ka][::-1]   # ends at node
        pb = thinned[kb] if wb == 0 else thinned[kb][::-1]   # starts at node
        sa = (pa[-1, 1] - pa[-2, 1]) / max(np.hypot(*(pa[-1, [0, 2]] - pa[-2, [0, 2]])), 1e-6)
        sb = (pb[1, 1] - pb[0, 1]) / max(np.hypot(*(pb[1, [0, 2]] - pb[0, [0, 2]])), 1e-6)
        if abs(sb - sa) > 0.03:
            jk[c].append((abs(sb - sa), E[i, 0], E[i, 2],
                          f"seam grade change {abs(sb - sa) * 100:.1f}% ({sa * 100:.1f}->{sb * 100:.1f}), {txt}"))
for c in ('bridge', 'near', 'other'):
    allk = kinks[c] + jk[c]
    print(f"\n2. ROUGH [{c}{' (<=60 m of bridge)' if c == 'near' else ''}]: {len(allk)} grade kinks >3% "
          f"({len(jk[c])} at record seams), {len(steps[c])} vertical steps >0.25 m at record joins")
    print("  worst kinks:")
    print("\n".join(worst(allk)))
    print("  worst steps:")
    print("\n".join(worst(steps[c])))

print(f"\n3. STEEP (>7% within 150 m of a bridge): {len(steep)} segments")
print("\n".join(worst(steep)))

# ---------------- 4. TWIN BRIDGES ----------------
# union bridge records into components via shared endpoints
par = {k: k for k in bidx}


def find(x):
    while par[x] != x:
        par[x] = par[par[x]]
        x = par[x]
    return x


bset = set(bidx.tolist())
for i, j in zip(a, b):
    ka, kb = ends[i][0], ends[j][0]
    if ka in bset and kb in bset and deg[i] == 2 and deg[j] == 2:
        par[find(ka)] = find(kb)
comps = defaultdict(list)
for k in bidx:
    comps[find(k)].append(k)
cl = list(comps.values())
cpts, cdir, cw, cgeo = [], [], [], []
for ks in cl:
    pp, dd, ww = [], [], []
    for k in ks:
        p = recs[k][4]
        t = np.gradient(p[:, [0, 2]], axis=0)
        t /= np.linalg.norm(t, axis=1, keepdims=True) + 1e-9
        pp.append(p); dd.append(t); ww.append(np.full(len(p), W[k]))
    cpts.append(np.concatenate(pp)); cdir.append(np.concatenate(dd)); cw.append(np.concatenate(ww))
    cgeo.append(shapely.multilinestrings(lines2d[ks]))
cgeo = np.array(cgeo)
ct = STRtree(cgeo)
ca, cb = ct.query(cgeo, predicate='dwithin', distance=8 + 2 * W.max() / 2)
twins = []
for i, j in zip(ca, cb):
    if i >= j:
        continue
    pa, pb = cpts[i], cpts[j]
    d2 = np.hypot(pa[:, None, 0] - pb[None, :, 0], pa[:, None, 2] - pb[None, :, 2])
    nj = d2.argmin(1)
    dist = shapely.distance(shapely.points(pa[:, 0], pa[:, 2]), cgeo[j])
    gap = dist - cw[i] / 2 - cw[j][nj] / 2
    cosang = np.abs((cdir[i] * cdir[j][nj]).sum(1))
    ok = (gap > 0.3) & (gap < 8) & (cosang > np.cos(np.radians(15)))
    if ok.sum() < 2:
        continue
    q = pa[ok]
    span = np.hypot(np.diff(q[:, 0]), np.diff(q[:, 2]))
    length = span[span < 10].sum()
    if length < 30:
        continue
    dy = np.abs(pa[ok, 1] - pb[nj[ok], 1])
    m = q[len(q) // 2]
    ka, kb = cl[i][0], cl[j][0]
    twins.append((length, m[0], m[2],
                  f"len {length:.0f} m, gap med {np.median(gap[ok]):.2f} (min {gap[ok].min():.2f}, max {gap[ok].max():.2f}) m, "
                  f"dy med {np.median(dy):.2f} max {dy.max():.2f} m, w {W[ka]:.1f}/{W[kb]:.1f}, '{nm(recs[ka][3])}' / '{nm(recs[kb][3])}'"))
print(f"\n4. TWIN BRIDGES WITH GAP (0.3-8 m, parallel <15 deg, >=30 m): {len(twins)} pairs")
print("\n".join(worst(twins, cell=1)))

# ---------------- 5. SIDEWALK ACROSS ROADWAY ----------------
cen = SWV[SWI].mean(1)
cp = shapely.points(cen[:, 0], cen[:, 2])
rad = W / 2 - 0.3
good = rad > 0.05
ridx = np.flatnonzero(good)
foot = shapely.buffer(lines2d[ridx], rad[ridx], cap_style='flat')
ft = STRtree(foot)
ti, fi = ft.query(cp, predicate='within')
rk = ridx[fi]
# road height at the triangle: skip sidewalks at another level (e.g. under a bridge)
ry = shapely.get_z(shapely.line_interpolate_point(lines3d[rk], shapely.line_locate_point(lines2d[rk], cp[ti])))
same = np.abs(ry - cen[ti, 1]) < 2.0
ti, rk = ti[same], rk[same]
bad_t, first = np.unique(ti, return_index=True)
bad_r = rk[first]
bend = np.concatenate([[recs[k][4][0], recs[k][4][-1]] for k in bidx]) if len(bidx) else np.zeros((0, 3))
nearb = np.zeros(len(bad_t), bool)
if len(bad_t) and len(bend):
    et2 = STRtree(shapely.points(bend[:, 0], bend[:, 2]))
    nearb[np.unique(et2.query(cp[bad_t], predicate='dwithin', distance=30)[0])] = True
print(f"\n5. SIDEWALK ACROSS ROADWAY: {len(bad_t)} of {len(SWI)} sidewalk tris inside a drivable footprint "
      f"({nearb.sum()} within 30 m of a bridge end; {BR[bad_r].sum()} on bridge decks)")
cells = defaultdict(lambda: [0, 0, 0.0, 0.0, None])
for t, k, nb in zip(bad_t, bad_r, nearb):
    key = (int(cen[t, 0] // 30), int(cen[t, 2] // 30))
    c = cells[key]
    c[0] += 1; c[1] += nb; c[2] = cen[t, 0]; c[3] = cen[t, 2]; c[4] = k
items = [(n, x, z, f"{n} tris{' NEAR BRIDGE END' if nb else ''}, road {CLS[recs[k][0]]}{' BRIDGE' if BR[k] else ''} '{nm(recs[k][3])}'")
         for n, nb, x, z, k in cells.values()]
print("  worst 30 m cells (all):")
print("\n".join(worst(items, cell=1)))
print("  worst 30 m cells near bridge ends:")
print("\n".join(worst([it for it, c in zip(items, cells.values()) if c[1]], cell=1)))

# ---------------- 6. HIGH TERRAIN STEP ----------------
dx = np.abs(np.diff(H, axis=1))
dz = np.abs(np.diff(H, axis=0))
jx, ix = np.nonzero(dx > 4)
jz, iz = np.nonzero(dz > 4)
cx = np.concatenate([GX0 + (ix + 0.5) * CELL, GX0 + iz * CELL])
cz = np.concatenate([GZ0 + jx * CELL, GZ0 + (jz + 0.5) * CELL])
cv = np.concatenate([dx[jx, ix], dz[jz, iz]])
nr = np.zeros(len(cv), bool)
if len(cv):
    rt = STRtree(lines2d)
    nr[np.unique(rt.query(shapely.points(cx, cz), predicate='dwithin', distance=30)[0])] = True
print(f"\n6. HIGH TERRAIN STEP (>4 m between adjacent {CELL} m cells): {len(cv)} cell pairs, {nr.sum()} within 30 m of a drivable road")
print("  worst near roads:")
print("\n".join(worst([(v, x, z, f"step {v:.1f} m") for v, x, z in zip(cv[nr], cx[nr], cz[nr])], cell=100)))
print("  worst overall:")
print("\n".join(worst([(v, x, z, f"step {v:.1f} m") for v, x, z in zip(cv, cx, cz)], cell=100)))

print(f"\nruntime {time.time() - T0:.1f}s")
