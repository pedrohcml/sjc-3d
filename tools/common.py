"""Projeção local e leitura dos dados brutos, compartilhado pelos scripts."""
import math, pathlib, duckdb, numpy as np, tifffile
from shapely import wkb

ROOT = pathlib.Path(__file__).resolve().parent.parent
RAW = ROOT / "data" / "raw"
LAT0, LON0 = -23.20, -45.88          # origem do mundo (x=leste, z=sul, metros)
KX = 111320 * math.cos(math.radians(LAT0))
KZ = 110574


def to_xz(lon, lat):
    return (np.asarray(lon) - LON0) * KX, -(np.asarray(lat) - LAT0) * KZ


def to_lonlat(x, z):
    return np.asarray(x) / KX + LON0, -np.asarray(z) / KZ + LAT0


def dem_mosaic():
    """Copernicus GLO-30 (S23/S24 x W046/W047) num único Raster: lat -22..-24, lon -47..-45."""
    a = np.zeros((7200, 7200), np.float32)
    for r, lat in enumerate((23, 24)):
        for c, lon in enumerate((47, 46)):
            t = Raster.tif(RAW / f"dem_S{lat}_00_W0{lon}_00.tif").a
            a[r * 3600:(r + 1) * 3600, c * 3600:(c + 1) * 3600] = t
    return Raster(a, -47.0, -22.0, 1 / 3600, 1 / 3600)


def db():
    d = duckdb.connect()
    d.execute("LOAD spatial")
    return d


def geoms(sql):
    """Executa SQL que devolve geometry WKB na 1ª coluna; devolve [(shapely, *resto)]."""
    rows = db().execute(sql).fetchall()
    return [(wkb.loads(bytes(r[0])),) + tuple(r[1:]) for r in rows]


class Raster:
    """Grade em EPSG:4326 (canto NW lon0/lat0, passo dx/dy em graus) com amostragem bilinear."""
    def __init__(self, a, lon0, lat0, dx, dy):
        self.a, self.lon0, self.lat0, self.dx, self.dy = a.astype(np.float32), lon0, lat0, dx, dy

    @classmethod
    def tif(cls, path):
        p = tifffile.TiffFile(path).pages[0]
        t, s = p.tags["ModelTiepointTag"].value, p.tags["ModelPixelScaleTag"].value
        return cls(p.asarray(), t[3], t[4], s[0], s[1])

    def crop(self, w, s, e, n):
        c0, c1 = int((w - self.lon0) / self.dx), int((e - self.lon0) / self.dx) + 1
        r0, r1 = int((self.lat0 - n) / self.dy), int((self.lat0 - s) / self.dy) + 1
        return Raster(self.a[r0:r1, c0:c1], self.lon0 + c0 * self.dx, self.lat0 - r0 * self.dy, self.dx, self.dy)

    def sample(self, lon, lat):
        c = (np.asarray(lon) - self.lon0) / self.dx - 0.5
        r = (self.lat0 - np.asarray(lat)) / self.dy - 0.5
        c0 = np.clip(np.floor(c).astype(int), 0, self.a.shape[1] - 2)
        r0 = np.clip(np.floor(r).astype(int), 0, self.a.shape[0] - 2)
        fc, fr = c - c0, r - r0
        a = self.a
        fc, fr = np.clip(fc, 0, 1), np.clip(fr, 0, 1)
        return ((a[r0, c0] * (1 - fc) + a[r0, c0 + 1] * fc) * (1 - fr)
                + (a[r0 + 1, c0] * (1 - fc) + a[r0 + 1, c0 + 1] * fc) * fr)
