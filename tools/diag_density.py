"""PNG de diagnóstico: densidade de prédios + limite municipal + grade de lat/lon."""
import numpy as np
from PIL import Image, ImageDraw
from common import RAW, ROOT, db, geoms

W, S, E, N = -45.99, -23.31, -45.71, -23.10
PX = 4000  # px por grau
w, h = int((E - W) * PX), int((N - S) * PX)
cnt = np.zeros((h, w), np.float32)
for x, y in db().execute(f"select (bbox.xmin+bbox.xmax)/2, (bbox.ymin+bbox.ymax)/2 from '{RAW}/buildings.parquet'").fetchall():
    c, r = int((x - W) * PX), int((N - y) * PX)
    if 0 <= c < w and 0 <= r < h:
        cnt[r, c] += 1
v = np.clip(cnt / 8, 0, 1)
img = Image.fromarray((255 - v * 255).astype(np.uint8)).convert("RGB")
d = ImageDraw.Draw(img)
P = lambda lon, lat: ((lon - W) * PX, (N - lat) * PX)
for g, name in geoms(f"select geometry, names.primary from '{RAW}/divisions.parquet' where subtype='locality'"):
    for poly in getattr(g, "geoms", [g]):
        d.line([P(*c) for c in poly.exterior.coords], fill=(220, 0, 0) if name == "São José dos Campos" else (0, 0, 220), width=2)
for g, cls in geoms(f"select geometry, class from '{RAW}/segments.parquet' where class in ('motorway','trunk','primary')"):
    d.line([P(*c) for c in g.coords], fill=(0, 160, 0), width=2)
for k in range(1, 28):
    lon = W + k * 0.01
    d.line([P(lon, S), P(lon, N)], fill=(200, 200, 255) if k % 5 else (120, 120, 255))
    d.text((P(lon, N)[0] + 2, 2), f"{lon:.2f}", fill=(0, 0, 0))
for k in range(1, 21):
    lat = S + k * 0.01
    d.line([P(W, lat), P(E, lat)], fill=(200, 200, 255) if k % 5 else (120, 120, 255))
    d.text((2, P(W, lat)[1] + 2), f"{lat:.2f}", fill=(0, 0, 0))
out = ROOT / "data" / "diag_density.png"
img.save(out)
print(out, img.size)
