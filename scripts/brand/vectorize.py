"""
Vetoriza o símbolo REPÚBLICA a partir do PNG original, camada a camada (uma por cor oficial).
1. Amplia 4x (bicúbico) para curvas suaves.
2. Classifica cada pixel na cor mais próxima: branco, terra, água, ar, fogo, dourado.
3. Dilata cada máscara 1,5 px (à escala original ~0,4 px) para não haver frestas entre camadas.
4. potrace por camada -> paths; junta num SVG com os hex OFICIAIS da paleta.
"""
import os
import re
import subprocess
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

# Uso: python vectorize.py <png-original> <svg-saida> <pasta-de-trabalho>
SRC = Path(sys.argv[1])
OUT = Path(sys.argv[2])
WORK = Path(sys.argv[3])
WORK.mkdir(parents=True, exist_ok=True)
POTRACE = os.environ.get("POTRACE", "potrace")  # potrace 1.16 no PATH ou em $POTRACE
SCALE = 4

# Centros de classificação = cores medidas no PNG; preenchimento = hex oficiais (folha DS v1.0).
LAYERS = [
    # (nome, cor medida no PNG, hex oficial)  — ordem de desenho: de trás para a frente
    ("terra", (154, 78, 46), "#8B4E35"),
    ("agua", (26, 100, 162), "#1261A0"),
    ("ar", (106, 198, 234), "#68C5E8"),
    ("fogo", (234, 84, 48), "#E6532D"),
    ("dourado", (246, 158, 36), "#F3B43F"),
]
WHITE = (255, 255, 255)

im = Image.open(SRC).convert("RGB")
w0, h0 = im.size
big = im.resize((w0 * SCALE, h0 * SCALE), Image.Resampling.BICUBIC)
px = np.asarray(big).astype(np.int32)

centers = np.array([WHITE] + [c for _, c, _ in LAYERS], dtype=np.int32)
dist = ((px[:, :, None, :] - centers[None, None, :, :]) ** 2).sum(-1)
plain = dist.argmin(-1)  # 0 = branco
plain_d = np.sqrt(dist.min(-1))

# Bordas suavizadas (antialiasing) são misturas "cor + branco". Modelo: p = W - a·(W - c).
# Para cada cor, o melhor `a` e o resíduo; se a mistura explica melhor o pixel do que
# a cor mais próxima, o pixel é dessa cor só se a >= 0,5 (senão é branco).
Wv = np.array(WHITE, dtype=np.float64)
P = px.astype(np.float64)
best_r = np.full(plain.shape, np.inf)
best_c = np.zeros(plain.shape, dtype=np.int64)
best_a = np.zeros(plain.shape)
for i, (_, c, _) in enumerate(LAYERS, start=1):
    v = Wv - np.array(c, dtype=np.float64)
    a = np.clip(((Wv - P) @ v) / (v @ v), 0, 1)
    resid = np.linalg.norm(P - (Wv - a[..., None] * v), axis=-1)
    better = resid < best_r
    best_r[better], best_c[better], best_a[better] = resid[better], i, a[better]

use_blend = best_r < plain_d
label = np.where(use_blend, np.where(best_a >= 0.5, best_c, 0), plain)

ys, xs = np.nonzero(label > 0)
pad = 8 * SCALE
x0, x1 = max(xs.min() - pad, 0), min(xs.max() + pad, label.shape[1])
y0, y1 = max(ys.min() - pad, 0), min(ys.max() + pad, label.shape[0])
label = label[y0:y1, x0:x1]
(WORK / "crop.txt").write_text(f"{x0} {y0} {x1} {y1}")
H, W = label.shape

paths = []
for i, (name, _, hexcolor) in enumerate(LAYERS, start=1):
    mask = Image.fromarray(((label == i) * 255).astype(np.uint8))
    mask = mask.filter(ImageFilter.MaxFilter(3))  # dilatação ~1,5 px
    bmp = WORK / f"{name}.bmp"
    # potrace: preto = forma. Invertemos (forma a preto em fundo branco).
    Image.fromarray(255 - np.asarray(mask)).convert("1").save(bmp)
    svg_layer = WORK / f"{name}.svg"
    subprocess.run(
        [str(POTRACE), str(bmp), "-s", "-o", str(svg_layer),
         "-t", str(6 * SCALE * SCALE), "-a", "1.0", "-O", "0.4", "-u", "10"],
        check=True,
    )
    text = svg_layer.read_text()
    transform = re.search(r'<g transform="([^"]+)"', text).group(1)
    ds = re.findall(r'<path d="([^"]+)"', text, flags=re.S)
    d = " ".join(" ".join(x.split()) for x in ds)
    paths.append((name, hexcolor, transform, d))
    print(f"{name}: {len(ds)} path(s), {len(d)} caracteres")

# potrace com -u 10 usa unidades de 1/10 px e já devolve o transform correspondente.
body = "\n".join(
    f'  <g id="{name}" transform="{t}" fill="{color}"><path d="{d}"/></g>' for name, color, t, d in paths
)
svg = f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" role="img" aria-labelledby="t">
  <title id="t">REPÚBLICA</title>
  <!-- Vetorização do PNG oficial (docs/brand/republica-logo.png), uma camada por cor da paleta oficial.
       Gerado por potrace; substituir pelo vetor do designer quando existir. -->
{body}
</svg>
"""
OUT.write_text(svg, encoding="utf-8")
print(f"SVG: {OUT} ({W}x{H}, {len(svg)//1024} KB)")
