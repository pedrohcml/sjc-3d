"""Prepara a passagem de Street View numa rua: grava data/frontage_<slug>.json e imprime as paradas
(lat, lon, rumo à esquerda L, rumo à direita O) e os prédios relevantes de cada lado.
Uso: python survey.py "Nome da Rua" slug [passo_m=200] [lat_s lat_n]"""
import sys, json, subprocess, numpy as np
from shapely.geometry import LineString
from common import ROOT, RAW, geoms, to_xz, to_lonlat

name, slug = sys.argv[1], sys.argv[2]
step = int(sys.argv[3]) if len(sys.argv) > 3 else 200
lat_s, lat_n = (sys.argv[4], sys.argv[5]) if len(sys.argv) > 5 else ("-90", "90")
out = subprocess.run([sys.executable, str(ROOT / "tools/frontage.py"), name, lat_s, lat_n, "30"], capture_output=True, text=True, encoding="utf-8")
(ROOT / f"data/frontage_{slug}.json").write_text(out.stdout, encoding="utf-8")
esc = name.replace("'", "''")
segs = [g for g, in geoms(f"select geometry from '{RAW}/segments.parquet' where names.primary='{esc}' and bbox.ymin > {lat_s} and bbox.ymax < {lat_n}")]
pts = np.concatenate([np.array(g.coords) for g in segs])
ax = np.linalg.svd(pts - pts.mean(0))[2][0]
ax = ax if ax[1] < 0 or (abs(ax[1]) < 1e-9 and ax[0] > 0) else -ax
pts = pts[np.argsort(pts @ ax)]
L = LineString(np.column_stack(to_xz(pts[:, 0], pts[:, 1]))).simplify(8)
bear = round(float(np.degrees(np.arctan2(*(np.array(L.coords[-1]) - L.coords[0]) * [1, -1]))) % 360)   # rumo geral
print(f"eixo {L.length:.0f} m, rumo {bear}; L={(bear - 90) % 360} O={(bear + 90) % 360}")
for s in range(step // 3, int(L.length), step):
    p = L.interpolate(s)
    lon, lat = to_lonlat(p.x, p.y)
    print(f"  s={s} {float(lat):.5f},{float(lon):.5f}")
for r in json.loads(out.stdout):
    if r["area"] > 200 or (r["floors"] or 0) > 3:
        print(r["side"], r["s"], r["area"], r["lat"], r["lon"], r["floors"], r["id"][:8])
