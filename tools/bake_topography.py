#!/usr/bin/env python3
"""Bake real-planet elevation for the Earth, Mars and Venus starting planets.

Writes, per planet (metres, north row first, longitude -180..180):
  crates/core/data/<name>.i16      512x256 int16, embedded in the simulation
  www/public/planets/<name>.topo.gz  4096x2048 surface detail, fetched on demand:
      gzip of int16 rows, quantised to STEP metres, each value stored as the
      difference from its left neighbour, low bytes first then high bytes.

    pip install rasterio numpy pillow
    python tools/bake_topography.py <download-dir> [earth|venus|mars ...]

Sources (credits in README):
  Earth  Terrain Tiles on AWS (terrarium encoding; ETOPO1, SRTM, GMTED and others)
  Mars   MGS MOLA 463 m DEM, USGS Astrogeology / NASA
  Venus  Magellan 4641 m global topography, USGS Astrogeology / NASA
"""
import gzip, io, math, os, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor
import numpy as np

W, H, STEP = 4096, 2048, 8
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
USGS = "https://asc-pds-services.s3.us-west-2.amazonaws.com/mosaic/"


def save(name, a):
    print(name, a.shape, "min %.0f mean %.0f max %.0f" % (a.min(), a.mean(), a.max()))
    small = a.reshape(256, H // 256, 512, W // 512).mean((1, 3))
    small.round().astype("<i2").tofile(os.path.join(ROOT, "crates/core/data", name + ".i16"))
    q = (a / STEP).round().astype(np.int16)
    d = np.diff(q, axis=1, prepend=np.int16(0)).astype("<i2").tobytes()
    out = os.path.join(ROOT, "www/public/planets")
    os.makedirs(out, exist_ok=True)
    blob = gzip.compress(d[0::2] + d[1::2], 9, mtime=0)
    open(os.path.join(out, name + ".topo.gz"), "wb").write(blob)
    print("  detail: %.1f MB" % (len(blob) / 1e6))


def earth(_):
    from PIL import Image
    z, n = 4, 16

    def tile(xy):
        url = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/%d/%d/%d.png" % (z, *xy)
        p = np.asarray(Image.open(io.BytesIO(urllib.request.urlopen(url).read())).convert("RGB"), np.float32)
        return xy, p[..., 0] * 256 + p[..., 1] + p[..., 2] / 256 - 32768

    merc = np.zeros((n * 256, n * 256), np.float32)
    with ThreadPoolExecutor(8) as ex:
        for (x, y), p in ex.map(tile, [(x, y) for x in range(n) for y in range(n)]):
            merc[y * 256:y * 256 + 256, x * 256:x * 256 + 256] = p
    out = np.zeros((H, W), np.float32)
    for j in range(H):
        lat = math.radians(90 - (j + 0.5) * 180 / H)
        my = (1 - math.asinh(math.tan(max(-1.4844, min(1.4844, lat)))) / math.pi) / 2 * n * 256 - 0.5
        y0 = max(0, min(n * 256 - 2, int(my)))
        f = max(0.0, min(1.0, my - y0))
        out[j] = merc[y0] * (1 - f) + merc[y0 + 1] * f
    # Web Mercator stops at 85 degrees: deep ocean lies north of it, and the
    # Antarctic plateau (already in the last row) south of it.
    top = int(H * 5 / 180) + 1
    out[:top] = np.minimum(out[:top], -2500)
    save("earth", out)


def usgs(name, file, cache):
    import rasterio
    from rasterio.enums import Resampling
    path = os.path.join(cache, file)
    if not os.path.exists(path):
        urllib.request.urlretrieve(USGS + file, path)
    with rasterio.open(path) as d:
        a = d.read(1, out_shape=(H, W), resampling=Resampling.average, masked=True).astype(np.float32)
    # Radar gaps: carry the neighbouring value across so no cliffs appear.
    v, m = a.data.copy(), np.ma.getmaskarray(a)
    for i in range(1, W):
        v[:, i] = np.where(m[:, i], v[:, i - 1], v[:, i])
    save(name, v)


JOBS = {
    "earth": earth,
    "venus": lambda c: usgs("venus", "Venus_Magellan_Topography_Global_4641m_v02.tif", c),
    "mars": lambda c: usgs("mars", "Mars_MGS_MOLA_DEM_mosaic_global_463m.tif", c),
}

if __name__ == "__main__":
    for job in sys.argv[2:] or JOBS:
        JOBS[job](sys.argv[1])
