# Vetorização do símbolo

Scripts que geraram `docs/brand/svg/` a partir de `docs/brand/republica-logo.png` (docs/design-system.md).

Requisitos: Python 3.11+ com `pillow` e `numpy`; [potrace 1.16](https://potrace.sourceforge.net) no PATH (ou na variável `POTRACE`); Chrome para renderizar na medição.

```bash
W=/tmp/vector                                                     # pasta de trabalho
python vectorize.py docs/brand/republica-logo.png $W/republica-symbol.svg $W
python variants.py  $W/republica-symbol.svg docs/brand/svg
# Medição: renderizar $W/republica-symbol.svg ao tamanho do recorte (crop.txt / 4) em $W/render.png, depois:
python measure.py   docs/brand/republica-logo.png $W
```

Resultado de 2026-10-11: silhueta 96,7 %, pixels coincidentes 98,9 %.
