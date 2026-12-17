"""Recorte de SJC do mapa global de altura de copa 1 m (Meta/WRI, CC BY 4.0) -> data/raw/chm_sjc.npz.
Lê só os tiles internos dos COGs públicos que cobrem a cidade (HTTP Range, urllib), sem baixar os arquivos inteiros.
Saída: altura de copa em metros (uint8), máximo em blocos de 2x2 px, na grade Web Mercator do arquivo."""
import json, math, io, urllib.request, numpy as np, tifffile
from common import ROOT, RAW

URL = "https://dataforgood-fb-data.s3.amazonaws.com/forests/v1/alsgedi_global_v6_float/chm/{}.tif"

class HttpFile(io.RawIOBase):
    def __init__(self, url):
        self.url, self.pos, self.cache = url, 0, {}
        r = urllib.request.urlopen(urllib.request.Request(url, method="HEAD")); self.size = int(r.headers["Content-Length"])
    def seekable(self): return True
    def readable(self): return True
    def tell(self): return self.pos
    def seek(self, o, w=0):
        self.pos = o if w == 0 else self.pos + o if w == 1 else self.size + o; return self.pos
    def read(self, n=-1):
        if n < 0 or n > self.size - self.pos: n = self.size - self.pos   # leitura no fim do arquivo
        if n == 0: return b""
        for t in range(6):                                  # servidor às vezes trava: prazo de 60 s e nova tentativa
            try:
                b = urllib.request.urlopen(urllib.request.Request(self.url, headers={"Range": f"bytes={self.pos}-{self.pos + n - 1}"}), timeout=60).read()
                if len(b) == n: break
            except OSError as e:
                print("  tentativa", t + 1, e, flush=True)
        else:
            raise IOError("falha ao baixar")
        self.pos += len(b); return b
    def readinto(self, buf):
        b = self.read(len(buf)); buf[:len(b)] = b; return len(b)

m = json.loads((ROOT / "web/data/meta.json").read_text(encoding="utf-8"))
xs = [p[0] for p in m["area"]]; zs = [p[1] for p in m["area"]]
lon0, lon1 = min(xs) / 102352 - 45.88 - 0.003, max(xs) / 102352 - 45.88 + 0.003
lat0, lat1 = -max(zs) / 110574 - 23.20 - 0.003, -min(zs) / 110574 - 23.20 + 0.003
merc = lambda lon, lat: (lon * 20037508.342789244 / 180, math.log(math.tan((90 + lat) * math.pi / 360)) * 6378137)
X0, Y0 = merc(lon0, lat0); X1, Y1 = merc(lon1, lat1)
parts = []
for key in ("210311112", "210311130"):
    part = RAW / f"chm_{key}.npz"                           # cada tile salvo ao terminar: não baixa de novo
    if part.exists():
        parts.append(dict(np.load(part))); print(key, "já baixado", flush=True); continue
    tf = tifffile.TiffFile(io.BufferedReader(HttpFile(URL.format(key)), buffer_size=1 << 16))
    pg = tf.pages[0]
    sx, sy = pg.tags["ModelPixelScaleTag"].value[:2]; tp = pg.tags["ModelTiepointTag"].value; ox, oy = tp[3], tp[4]
    if pg.is_tiled:
        tw, th = pg.tilewidth, pg.tilelength
    else:                                                   # arquivo em faixas: cada faixa = largura inteira
        tw, th = pg.imagewidth, pg.rowsperstrip
    ntx = -(-pg.imagewidth // tw)
    c0, c1 = max(0, int((X0 - ox) / sx)), min(pg.imagewidth, int((X1 - ox) / sx) + 1)
    r0, r1 = max(0, int((oy - Y1) / sy)), min(pg.imagelength, int((oy - Y0) / sy) + 1)
    c0 -= c0 % 2; r0 -= r0 % 2
    need = sum(pg.databytecounts[ty * ntx + tx] for ty in range(r0 // th, (r1 - 1) // th + 1) for tx in range(c0 // tw, (c1 - 1) // tw + 1))
    print(key, pg.dtype, (sx, sy), "bloco", tw, th, "janela px", c1 - c0, r1 - r0, "baixar", round(need / 1e6), "MB", flush=True)
    if c1 <= c0 or r1 <= r0:
        continue
    out = np.zeros(((r1 - r0 + 1) // 2 + 1, (c1 - c0 + 1) // 2 + 1), np.uint8)
    fh = tf.filehandle
    # faixas de 1 linha, contíguas no arquivo: lê ~512 linhas por requisição e decodifica cada uma
    rows = list(range(r0, r1))
    for k in range(0, len(rows), 512):
        blk = rows[k:k + 512]
        offs = [pg.dataoffsets[r * ntx + c0 // tw] for r in blk]; cnts = [pg.databytecounts[r * ntx + c0 // tw] for r in blk]
        lo, hi = min(offs), max(o + c for o, c in zip(offs, cnts))
        fh.seek(lo); buf = fh.read(hi - lo)
        for r, o, c in zip(blk, offs, cnts):
            a = pg.decode(buf[o - lo:o - lo + c], r * ntx)[0].reshape(-1)[c0:c1]
            a = a[:len(a) // 2 * 2].reshape(-1, 2).max(axis=1)
            o2 = out[(r - r0) // 2]; np.maximum(o2[:len(a)], a, out=o2[:len(a)])
        print("linhas", k + len(blk), "/", len(rows), flush=True)
    parts.append(dict(chm=out, x0=ox + c0 * sx, y0=oy - r0 * sy, res=2 * sx))
    np.savez_compressed(part, **parts[-1])
    print(key, "ok", out.shape, flush=True)
np.savez_compressed(RAW / "chm_sjc.npz", **{f"{k}{i}": v for i, p in enumerate(parts) for k, v in p.items()}, n=len(parts))
print("ok", RAW / "chm_sjc.npz", round((RAW / "chm_sjc.npz").stat().st_size / 1e6, 1), "MB")
