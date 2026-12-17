"""Lista os prédios com frente para uma rua, ordenados ao longo dela, para conferência no Street View.
Uso: python frontage.py "Avenida Nove de Julho" S N   (faixa de latitude opcional)"""
import sys, json, numpy as np, shapely
from shapely.geometry import LineString
from common import RAW, to_xz, to_lonlat, geoms

name = sys.argv[1]
lat_s, lat_n = (float(sys.argv[2]), float(sys.argv[3])) if len(sys.argv) > 3 else (-90, 90)
proj = lambda g: shapely.transform(g, lambda c: np.column_stack(to_xz(c[:, 0], c[:, 1])))
segs = [g for g, in geoms(f"select geometry from '{RAW}/segments.parquet' where names.primary='{name.replace(chr(39), chr(39) * 2)}' and bbox.ymin > {lat_s} and bbox.ymax < {lat_n}")]
pts = np.concatenate([np.array(g.coords) for g in segs])
lon_w, lon_e = (float(sys.argv[5]), float(sys.argv[6])) if len(sys.argv) > 6 else (-180, 180)
pts = pts[(pts[:, 0] > lon_w) & (pts[:, 0] < lon_e)]
ax = np.linalg.svd(pts - pts.mean(0))[2][0]            # eixo principal da rua
ax = ax if ax[1] < 0 or (abs(ax[1]) < 1e-9 and ax[0] > 0) else -ax   # orienta para o sul (ou leste)
pts = pts[np.argsort(pts @ ax)]
axis = LineString(np.column_stack(to_xz(pts[:, 0], pts[:, 1]))).simplify(8)
W, S, E, N = pts[:, 0].min(), pts[:, 1].min(), pts[:, 0].max(), pts[:, 1].max()
out = []
for g, bid, h, fl in geoms(f"""select geometry, id, height, num_floors from '{RAW}/buildings.parquet'
        where bbox.xmin < {E + .0006} and bbox.xmax > {W - .0006} and bbox.ymin < {N + .0006} and bbox.ymax > {S - .0006}"""):
    p = proj(g)
    if p.distance(axis) > float(sys.argv[4] if len(sys.argv) > 4 else 30):
        continue
    c = p.centroid
    s = axis.project(c)
    a = axis.interpolate(s); b = axis.interpolate(min(s + 1, axis.length))
    side = "L" if (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x) < 0 else "O"   # leste/oeste indo para o sul (x=leste, z=sul)
    lon, lat = to_lonlat(c.x, c.y)
    out.append(dict(id=bid, side=side, s=round(s), lat=round(float(lat), 6), lon=round(float(lon), 6),
                    area=round(p.area), dist=round(p.distance(axis), 1), h=h, floors=fl))
out.sort(key=lambda r: (r["side"], r["s"]))
print(json.dumps(out, ensure_ascii=False))
print(len(out), "prédios; eixo", round(axis.length), "m", file=sys.stderr)
