/**
 * Gera `src/reports/symbol.ts` a partir do símbolo oficial (docs/brand/svg/republica-symbol.svg):
 * as cinco camadas da paleta, para os relatórios em PDF desenharem o logótipo em vetor.
 * Correr de novo quando o vetor mudar:  node apps/api/scripts/brand-symbol.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..', '..', '..');
const svg = readFileSync(join(root, 'docs', 'brand', 'svg', 'republica-symbol.svg'), 'utf8');

const viewBox = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(svg);
if (!viewBox) throw new Error('viewBox em falta');
const layers = [
  ...svg.matchAll(
    /<g id="(\w+)" transform="([^"]+)" fill="(#[0-9A-Fa-f]{6})"><path d="([^"]+)"\/>/g,
  ),
].map(([, id, transform, fill, d]) => ({ id, transform, fill, d: d.replace(/\s+/g, ' ').trim() }));
if (layers.length !== 5) throw new Error(`esperava 5 camadas, encontrei ${layers.length}`);
const [transform] = new Set(layers.map((l) => l.transform));
const t = /translate\(([-\d.]+),([-\d.]+)\) scale\(([-\d.]+),([-\d.]+)\)/.exec(transform ?? '');
if (!t || new Set(layers.map((l) => l.transform)).size !== 1)
  throw new Error('transformação inesperada');

const out = `// Gerado por apps/api/scripts/brand-symbol.mjs a partir de docs/brand/svg/republica-symbol.svg.
// Não editar à mão.

/** Símbolo oficial da REPÚBLICA: tamanho do desenho e as cinco camadas (uma por cor). */
export const SYMBOL = {
  width: ${Number(viewBox[1])},
  height: ${Number(viewBox[2])},
  /** Transformação comum às camadas (a do SVG). */
  translate: [${Number(t[1])}, ${Number(t[2])}],
  scale: [${Number(t[3])}, ${Number(t[4])}],
  layers: [
${layers.map((l) => `    { id: '${l.id}', fill: '${l.fill.toUpperCase()}', d: '${l.d}' },`).join('\n')}
  ],
} as const;
`;
writeFileSync(join(root, 'apps', 'api', 'src', 'reports', 'symbol.ts'), out);
process.stdout.write(`symbol.ts: ${layers.length} camadas, ${Math.round(out.length / 1024)} KB\n`);
