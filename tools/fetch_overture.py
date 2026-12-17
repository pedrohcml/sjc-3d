"""Baixa dados Overture Maps (OSM + prédios de ML) para a bbox urbana de SJC em GeoParquet."""
import duckdb, pathlib, sys

REL = "2026-11-18.0"
W, S, E, N = -45.99, -23.31, -45.71, -23.10  # bbox urbana ampla; recorte fino depois
OUT = pathlib.Path(__file__).resolve().parent.parent / "data" / "raw"
OUT.mkdir(parents=True, exist_ok=True)

THEMES = {
    "buildings": "buildings/type=building",
    "segments": "transportation/type=segment",
    "connectors": "transportation/type=connector",
    "land_use": "base/type=land_use",
    "land": "base/type=land",
    "water": "base/type=water",
    "infrastructure": "base/type=infrastructure",
    "places": "places/type=place",
    "divisions": "divisions/type=division_area",
}

db = duckdb.connect()
for ext in ("httpfs", "spatial"):
    db.execute(f"INSTALL {ext}; LOAD {ext};")
db.execute("SET s3_region='us-west-2';")

for name in sys.argv[1:] or THEMES:
    src = f"s3://overturemaps-us-west-2/release/{REL}/theme={THEMES[name]}/*"
    dst = (OUT / f"{name}.parquet").as_posix()
    db.execute(f"""COPY (SELECT * FROM read_parquet('{src}', hive_partitioning=1)
        WHERE bbox.xmin < {E} AND bbox.xmax > {W} AND bbox.ymin < {N} AND bbox.ymax > {S})
        TO '{dst}' (FORMAT parquet)""")
    n = db.execute(f"SELECT count(*) FROM '{dst}'").fetchone()[0]
    print(name, n, flush=True)
