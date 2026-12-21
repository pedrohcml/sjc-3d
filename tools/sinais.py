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
assert len(out["c"]) > 1000
json.dump(out, open(R / "web/data/sinais.json", "w"), separators=(",", ":"))
