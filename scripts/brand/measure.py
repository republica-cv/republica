"""Mede a fidelidade do SVG (render.png) ao PNG original, camada a camada, com classificação
que entende bordas suavizadas (mistura cor + branco)."""
import sys
from pathlib import Path

import numpy as np
from PIL import Image

# Uso: python measure.py <png-original> <pasta-de-trabalho com crop.txt e render.png>
ORIGINAL = Path(sys.argv[1])
HERE = Path(sys.argv[2])
x0, y0, _, _ = (int(v) for v in (HERE / "crop.txt").read_text().split())
x0 //= 4
y0 //= 4

rend = np.asarray(Image.open(HERE / "render.png").convert("RGB")).astype(float)
H, W, _ = rend.shape
orig = np.asarray(Image.open(ORIGINAL).convert("RGB"))[y0 : y0 + H, x0 : x0 + W].astype(float)

NAMES = ["terra", "agua", "ar", "fogo", "dourado"]
MEASURED = [(154, 78, 46), (26, 100, 162), (106, 198, 234), (234, 84, 48), (246, 158, 36)]
OFFICIAL = [(0x8B, 0x4E, 0x35), (0x12, 0x61, 0xA0), (0x68, 0xC5, 0xE8), (0xE6, 0x53, 0x2D), (0xF3, 0xB4, 0x3F)]
WV = np.array([255.0, 255.0, 255.0])


def label(img, pal):
    cs = np.array([(255, 255, 255)] + pal, float)
    d = np.sqrt(((img[:, :, None, :] - cs[None, None]) ** 2).sum(-1))
    plain, pd = d.argmin(-1), d.min(-1)
    br = np.full(plain.shape, np.inf)
    bc = np.zeros(plain.shape, int)
    ba = np.zeros(plain.shape)
    for i, c in enumerate(pal, 1):
        v = WV - np.array(c, float)
        a = np.clip(((WV - img) @ v) / (v @ v), 0, 1)
        r = np.linalg.norm(img - (WV - a[..., None] * v), axis=-1)
        m = r < br
        br[m], bc[m], ba[m] = r[m], i, a[m]
    return np.where(br < pd, np.where(ba >= 0.5, bc, 0), plain)


lo, lr = label(orig, MEASURED), label(rend, OFFICIAL)
print(f"{'camada':9s} {'IoU':>6s}  {'px original':>11s} {'px vetor':>9s}")
for i, n in enumerate(NAMES, 1):
    a, b = lo == i, lr == i
    print(f"{n:9s} {(a & b).sum() / max((a | b).sum(), 1):6.1%}  {a.sum():11d} {b.sum():9d}")
fo, fr = lo > 0, lr > 0
print(f"{'silhueta':9s} {(fo & fr).sum() / (fo | fr).sum():6.1%}")
print(f"pixels coincidentes: {(lo == lr).mean():.2%}")

a, b = lo == 5, lr == 5
where = {
    (NAMES[k - 1] if k else "branco"): int(((lr == k) & a & ~b).sum())
    for k in range(6)
    if ((lr == k) & a & ~b).sum()
}
print("dourado: so no original:", int((a & ~b).sum()), "| so no vetor:", int((b & ~a).sum()), "| original->vetor:", where)
