"""Gera as variantes do símbolo fiel a partir do SVG a cores (republica-symbol.svg)."""
import re
import sys
from pathlib import Path

src = Path(sys.argv[1])
out_dir = Path(sys.argv[2])
svg = src.read_text(encoding="utf-8")
vb = re.search(r'viewBox="0 0 (\d+) (\d+)"', svg)
W, H = int(vb.group(1)), int(vb.group(2))
groups = re.findall(r'(  <g id="(\w+)" transform="([^"]+)" fill="(#[0-9A-F]{6})"><path d="([^"]+)"/></g>)', svg)
assert [g[1] for g in groups] == ["terra", "agua", "ar", "fogo", "dourado"], [g[1] for g in groups]

HEADER = (
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" role="img" aria-labelledby="t">\n'
    '  <title id="t">REPÚBLICA</title>\n'
    "  <!-- {note} -->\n"
)
# Separação entre a chama interior e a exterior nas versões de uma cor (como no original
# monocromático): contorno na cor do fundo, ~0,7 % da largura. Unidades potrace = 1/10 px.
SEPARATION = round(W * 0.007 * 10)


def one_color(fill: str, cutout: str, note: str) -> str:
    parts = [HEADER.format(w=W, h=H, note=note)]
    for _, name, transform, _, d in groups:
        extra = (
            f' stroke="{cutout}" stroke-width="{SEPARATION}" paint-order="stroke"'
            if name == "dourado"
            else ""
        )
        parts.append(f'  <g id="{name}" transform="{transform}" fill="{fill}"{extra}><path d="{d}"/></g>\n')
    parts.append("</svg>\n")
    return "".join(parts)


(out_dir / "republica-symbol.svg").write_text(svg, encoding="utf-8")
(out_dir / "republica-symbol-mono.svg").write_text(
    one_color(
        "currentColor",
        "var(--republica-mark-cutout, #FFFFFB)",
        "Símbolo fiel, uma cor (currentColor). Separação da chama na cor do fundo via --republica-mark-cutout.",
    ),
    encoding="utf-8",
)
(out_dir / "republica-symbol-inverse.svg").write_text(
    one_color("#FFFFFB", "#0B1B33", "Símbolo fiel, invertido (branco) para fundos navy ou fotografia."),
    encoding="utf-8",
)

# Ícone de app 1024x1024: fundo branco quadrado (cada plataforma aplica a máscara), símbolo a ~78 %.
scale = 1024 * 0.78 / max(W, H)
tx, ty = (1024 - W * scale) / 2, (1024 - H * scale) / 2
inner = "".join(g[0] + "\n" for g in groups)
(out_dir / "republica-app-icon.svg").write_text(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">\n'
    "  <!-- Ícone de app (iOS/Android/desktop/PWA), símbolo fiel. Quadrado: cada plataforma aplica a máscara. -->\n"
    '  <rect width="1024" height="1024" fill="#FFFFFB"/>\n'
    f'  <g transform="translate({tx:.2f} {ty:.2f}) scale({scale:.6f})">\n{inner}  </g>\n'
    "</svg>\n",
    encoding="utf-8",
)
print("variantes geradas em", out_dir)
