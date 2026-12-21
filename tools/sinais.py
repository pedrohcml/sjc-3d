"""Travessias, semáforos e PARE reais (Overture/OSM, já baixados em data/raw) -> web/data/sinais.json: listas planas [x, z, ...]."""
import json, pathlib, duckdb
from common import *

R = pathlib.Path(__file__).resolve().parent.parent
db = duckdb.connect(); db.execute("LOAD spatial")
out = {}
for key, cls in (("c", "crossing"), ("s", "traffic_signals"), ("p", "stop")):
    rows = db.execute(f"""select ST_X(ST_Centroid(geometry)), ST_Y(ST_Centroid(geometry)), source_tags from '{(R / "data/raw/infrastructure.parquet").as_posix()}'
        where class = '{cls}'""").fetchall()
    # travessia sem pintura ("unmarked"/"no") não ganha faixa
    ok = [(lo, la) for lo, la, t in rows if key != "c" or not ({(t or {}).get("crossing"), (t or {}).get("crossing:markings")} & {"unmarked", "no"})]
    out[key] = [round(float(v), 1) for lo, la in ok for v in to_xz(lo, la)]
    print(cls, len(rows), "->", len(ok))
# rotatórias: o Overture nem sempre traz a mão única delas; acha pelo desenho (malha fechada, quase círculo, raio de 5 a 60 m)
import math, shapely
from shapely.ops import polygonize, unary_union
lines = [shapely.LineString(np.column_stack(to_xz(*np.array(g.coords)[:, :2].T))) for g, in geoms(
    f"select geometry from '{RAW / 'segments.parquet'}' where subtype = 'road' and class in ('trunk','primary','secondary','tertiary','residential','unclassified','living_street')")]
rings = [p for p in polygonize(unary_union(lines)) if 5 < math.sqrt(p.area / math.pi) < 60 and 4 * math.pi * p.area / p.exterior.length ** 2 > 0.88]
out["r"] = [round(v, 1) for p in rings for v in (p.centroid.x, p.centroid.y, math.sqrt(p.area / math.pi))]
print("rotatorias", len(rings))
assert all(any(math.hypot(x - p.centroid.x, z - p.centroid.y) < 60 for p in rings) for x, z in ((5095, 4630), (-6694, 432), (4840, -2736), (2620, -1618)))
assert len(out["c"]) > 1000
json.dump(out, open(R / "web/data/sinais.json", "w"), separators=(",", ":"))
