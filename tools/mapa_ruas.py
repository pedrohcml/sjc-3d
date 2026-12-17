"""Ruas da cidade inteira para o mapa (tecla M): web/data/roads.bin, Int16 [cls, n, x0, z0, x1, z1, ...]* em metros.
Lê os chunks já gerados; build.py chama no fim. Uso avulso: python tools/mapa_ruas.py"""
import json, glob, pathlib
import numpy as np, shapely

OUT = pathlib.Path(__file__).resolve().parent.parent / "web" / "data"


def gera(out=OUT):
    buf = []
    for f in glob.glob(str(out / "chunks" / "*.json")):
        for r in json.loads(pathlib.Path(f).read_text(encoding="utf-8"))["r"]:
            a = np.array(r[4], float).reshape(-1, 3)[:, [0, 2]]
            if len(a) < 2:
                continue
            a = np.array(shapely.LineString(a).simplify(1.5).coords)
            buf.append(np.concatenate([[r[0], len(a)], np.rint(a).ravel()]))
    v = np.concatenate(buf)
    assert np.abs(v).max() < 32767
    v.astype("<i2").tofile(out / "roads.bin")
    return len(buf), len(v) * 2


if __name__ == "__main__":
    n, b = gera()
    a = np.fromfile(OUT / "roads.bin", "<i2")
    assert a[1] >= 2 and a[0] >= 0                       # 1º registro: classe e nº de pontos válidos
    print("ruas", n, "bytes", b)
