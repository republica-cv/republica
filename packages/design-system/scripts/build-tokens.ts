/**
 * Gera as saídas do design system a partir de tokens/*.json (formato W3C Design Tokens).
 * Executar com: pnpm --filter @republica/design-system build:tokens
 *
 * Saídas (não editar à mão):
 *   generated/tokens.css   — variáveis CSS com temas claro/escuro (web, admin, desktop)
 *   generated/theme.css    — tema Tailwind v4 que expõe os tokens como utilitários
 *   src/generated/tokens.ts — objeto tipado (mobile/React Native e lógica JS)
 *   generated/preview.html  — pré-visualização visual dos tokens
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CONTRAST_PAIRS, contrastRatio } from '../src/contrast.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const HEADER = 'GERADO a partir de tokens/*.json — não editar à mão.';

interface Token<T = unknown> {
  $value: T;
  $description?: string;
}
type Group<T = unknown> = Record<string, Token<T> | string>;
interface Typography {
  fontSize: number;
  lineHeight: number;
  fontWeight: number;
}

const readJson = (file: string): Record<string, unknown> =>
  JSON.parse(readFileSync(join(root, 'tokens', file), 'utf8')) as Record<string, unknown>;

/** Valores de um grupo, ignorando chaves `$type`/`$description`. */
function values<T>(group: unknown): Record<string, T> {
  const out: Record<string, T> = {};
  for (const [key, token] of Object.entries(group as Group<T>)) {
    if (key.startsWith('$') || typeof token === 'string') continue;
    out[key] = token.$value;
  }
  return out;
}

const primitives = readJson('primitives.json');
const semantic = readJson('semantic.json');

const font = primitives.font as { family: unknown; weight: unknown };
const motion = primitives.motion as { duration: unknown; easing: unknown };

const palette = values<string>(primitives.color);
const fontFamily = values<string[]>(font.family);
const fontWeight = values<number>(font.weight);
const typography = values<Typography>(primitives.typography);
const space = values<number>(primitives.space);
const radius = values<number>(primitives.radius);
const shadow = values<string>(primitives.shadow);
const duration = values<number>(motion.duration);
const easing = values<[number, number, number, number]>(motion.easing);
const touch = values<number>(primitives.touch);
const breakpoint = values<number>(primitives.breakpoint);

function resolve(ref: string): string {
  const match = /^\{color\.([\w-]+)\}$/.exec(ref);
  if (!match?.[1]) return ref;
  const value = palette[match[1]];
  if (!value) throw new Error(`Referência inexistente: ${ref}`);
  return value;
}

const themes = {
  light: Object.fromEntries(
    Object.entries(values<string>(semantic.light)).map(([k, v]) => [k, resolve(v)]),
  ),
  dark: Object.fromEntries(
    Object.entries(values<string>(semantic.dark)).map(([k, v]) => [k, resolve(v)]),
  ),
};

if (Object.keys(themes.light).join() !== Object.keys(themes.dark).join()) {
  throw new Error('Os temas claro e escuro têm de definir os mesmos tokens, pela mesma ordem.');
}

// ── CSS ────────────────────────────────────────────────────────────────
const px = (n: number) => `${n}px`;
const rem = (n: number) => `${n / 16}rem`;
const fontStack = (list: string[]) =>
  list.map((f) => (/[\s-]/.test(f) && !f.startsWith('-') ? `'${f}'` : f)).join(', ');
const bezier = (b: number[]) => `cubic-bezier(${b.join(', ')})`;
const colorVars = (theme: Record<string, string>, indent: string) =>
  Object.entries(theme)
    .map(([k, v]) => `${indent}--color-${k}: ${v};`)
    .join('\n');

const staticVars = [
  ...Object.entries(fontFamily).map(([k, v]) => `--font-${k}: ${fontStack(v)};`),
  ...Object.entries(space).map(([k, v]) => `--space-${k}: ${px(v)};`),
  ...Object.entries(radius).map(([k, v]) => `--radius-${k}: ${px(v)};`),
  ...Object.entries(shadow).map(([k, v]) => `--shadow-${k}: ${v};`),
  ...Object.entries(duration).map(([k, v]) => `--motion-${k}: ${v}ms;`),
  ...Object.entries(easing).map(([k, v]) => `--ease-${k}: ${bezier(v)};`),
  `--touch-min: ${px(touch.min ?? 44)};`,
];

const tokensCss = `/* ${HEADER} */

:root,
[data-theme='light'] {
  color-scheme: light;
${staticVars.map((v) => `  ${v}`).join('\n')}

${colorVars(themes.light, '  ')}
}

/* Tema escuro: segue o sistema, a menos que o utilizador tenha escolhido claro. */
@media (prefers-color-scheme: dark) {
  :root:not([data-theme='light']) {
    color-scheme: dark;
${colorVars(themes.dark, '    ')}
  }
}

[data-theme='dark'] {
  color-scheme: dark;
${colorVars(themes.dark, '  ')}
}

@media (prefers-reduced-motion: reduce) {
  :root {
    --motion-fast: 0ms;
    --motion-normal: 0ms;
    --motion-slow: 0ms;
  }
}
`;

/** Aliases Tailwind: nomes distintos das variáveis de tema para evitar referências circulares. */
const TAILWIND_COLOR_ALIASES: Record<string, string> = {
  canvas: 'bg-primary',
  'canvas-subtle': 'bg-secondary',
  card: 'surface',
  fg: 'text-primary',
  'fg-muted': 'text-secondary',
  'on-brand': 'text-on-accent',
  brand: 'accent',
  'brand-hover': 'accent-hover',
  link: 'accent-secondary',
  line: 'border',
  'focus-ring': 'focus',
  positive: 'success',
  caution: 'warning',
  negative: 'danger',
  sidebar: 'sidebar-bg',
  'sidebar-fg': 'sidebar-text',
  'sidebar-fg-muted': 'sidebar-text-muted',
  'sidebar-active-bg': 'sidebar-active',
  ...Object.fromEntries(([1, 2, 3, 4, 5, 6] as const).map((n) => [`cat-${n}`, `category-${n}`])),
  chart: 'chart-series',
};

for (const target of Object.values(TAILWIND_COLOR_ALIASES)) {
  if (!(target in themes.light)) throw new Error(`Alias Tailwind sem token: ${target}`);
}

const themeCss = `/* ${HEADER}
 * Uso numa app Tailwind v4:
 *   @import 'tailwindcss';
 *   @import '@republica/design-system/theme.css';
 */
@import './tokens.css';

@theme inline {
${Object.entries(TAILWIND_COLOR_ALIASES)
  .map(([alias, token]) => `  --color-${alias}: var(--color-${token});`)
  .join('\n')}
}

@theme {
  --font-sans: ${fontStack(fontFamily.body ?? [])};
${Object.entries(fontFamily)
  .map(([k, v]) => `  --font-${k}: ${fontStack(v)};`)
  .join('\n')}
${Object.entries(radius)
  .map(([k, v]) => `  --radius-${k}: ${px(v)};`)
  .join('\n')}
${Object.entries(shadow)
  .map(([k, v]) => `  --shadow-${k}: ${v};`)
  .join('\n')}
${Object.entries(easing)
  .map(([k, v]) => `  --ease-${k}: ${bezier(v)};`)
  .join('\n')}
${Object.entries(typography)
  .map(
    ([k, t]) =>
      `  --text-${k}: ${rem(t.fontSize)};\n  --text-${k}--line-height: ${t.lineHeight};\n  --text-${k}--font-weight: ${t.fontWeight};`,
  )
  .join('\n')}
${Object.entries(breakpoint)
  .map(([k, v]) => `  --breakpoint-${k}: ${rem(v)};`)
  .join('\n')}
}
`;

// ── TypeScript ────────────────────────────────────────────────────────
const tokensObject = {
  color: { palette, light: themes.light, dark: themes.dark },
  font: { family: fontFamily, weight: fontWeight },
  typography,
  space,
  radius,
  shadow,
  motion: { duration, easing },
  touch,
  breakpoint,
};

const tokensTs = `// ${HEADER}
export const tokens = ${JSON.stringify(tokensObject, null, 2)} as const;
`;

// ── Pré-visualização ──────────────────────────────────────────────────
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const swatch = (name: string, hex: string) =>
  `<figure class="sw"><div style="background:${hex}"></div><figcaption><b>${esc(name)}</b><code>${hex}</code></figcaption></figure>`;

function contrastRows(themeName: 'light' | 'dark'): string {
  const theme = themes[themeName];
  return CONTRAST_PAIRS.map(({ foreground, background, minimum, usage }) => {
    const fg = theme[foreground] ?? '#000000';
    const bg = theme[background] ?? '#ffffff';
    const ratio = contrastRatio(fg, bg);
    const ok = ratio >= minimum;
    return `<tr><td><span class="chip" style="color:${fg};background:${bg}">Aa</span></td><td>${foreground} / ${background}</td><td>${usage}</td><td>${ratio.toFixed(2)}</td><td>${minimum}</td><td class="${ok ? 'ok' : 'ko'}">${ok ? '✓' : '✗'}</td></tr>`;
  }).join('');
}

const semanticPanel = (themeName: 'light' | 'dark', label: string) => `
<section data-theme="${themeName}" class="panel">
  <h3>${label}</h3>
  <div class="grid">${Object.entries(themes[themeName])
    .map(([k, v]) => swatch(k, v))
    .join('')}</div>
  <div class="demo">
    <p class="h-editorial">Uma nova República para uma nova era.</p>
    <p style="color:var(--color-text-secondary)">Mais liberdade. Mais oportunidades. Mais futuro. <a href="#">Ler mais →</a></p>
    <div class="row">
      <button class="btn primary">Conheça a nossa visão →</button>
      <button class="btn secondary">Participe</button>
      <span class="badge" style="--c:var(--color-success)">✓ Aprovada</span>
      <span class="badge" style="--c:var(--color-warning)">◷ Em revisão</span>
      <span class="badge" style="--c:var(--color-danger)">! Erro</span>
    </div>
    <div class="card">
      <small style="color:var(--color-category-1)">● Economia</small>
      <h4>Cartão de exemplo</h4>
      <p style="color:var(--color-text-secondary)">Superfície, borda, sombra e raio dos tokens.</p>
    </div>
  </div>
  <table><thead><tr><th></th><th>Par</th><th>Uso</th><th>Rácio</th><th>Mín.</th><th></th></tr></thead><tbody>${contrastRows(themeName)}</tbody></table>
</section>`;

const previewHtml = `<!doctype html>
<!-- ${HEADER} -->
<html lang="pt-PT">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>REPÚBLICA — Design tokens</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@500;600&family=Inter:wght@400;500;600&family=Sora:wght@500;600;700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="./tokens.css">
<style>
  body { margin: 0; font-family: var(--font-body); background: var(--color-bg-secondary); color: var(--color-text-primary); }
  header { background: var(--color-sidebar-bg); color: var(--color-sidebar-text); padding: var(--space-8) var(--space-6); }
  header h1 { font-family: var(--font-heading); margin: 0; letter-spacing: .2em; }
  header p { color: var(--color-sidebar-text-muted); margin: var(--space-2) 0 0; }
  main { padding: var(--space-6); display: grid; gap: var(--space-6); max-width: 1400px; margin: 0 auto; }
  h2, h3, h4 { font-family: var(--font-heading); }
  .panel { background: var(--color-bg-primary); color: var(--color-text-primary); border-radius: var(--radius-lg); padding: var(--space-6); border: 1px solid var(--color-border); }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: var(--space-3); }
  .sw { margin: 0; border: 1px solid var(--color-border); border-radius: var(--radius-md); overflow: hidden; background: var(--color-surface); }
  .sw div { height: 48px; }
  .sw figcaption { padding: var(--space-2); font-size: 12px; display: grid; }
  .sw code { color: var(--color-text-secondary); }
  .demo { margin: var(--space-6) 0; display: grid; gap: var(--space-4); }
  .h-editorial { font-family: var(--font-editorial); font-size: 40px; font-weight: 600; margin: 0; line-height: 1.15; }
  a { color: var(--color-accent-secondary); }
  .row { display: flex; flex-wrap: wrap; gap: var(--space-3); align-items: center; }
  .btn { min-height: var(--touch-min); padding: 0 var(--space-6); border-radius: var(--radius-full); font: 600 14px var(--font-heading); cursor: pointer; transition: background var(--motion-fast) var(--ease-standard); }
  .btn:focus-visible { outline: 2px solid var(--color-focus); outline-offset: 2px; }
  .primary { background: var(--color-accent); color: var(--color-text-on-accent); border: 0; }
  .primary:hover { background: var(--color-accent-hover); }
  .secondary { background: transparent; color: var(--color-text-primary); border: 1.5px solid var(--color-text-primary); }
  .badge { color: var(--c); background: color-mix(in oklab, var(--c) 12%, transparent); border-radius: var(--radius-full); padding: 4px 12px; font-size: 12px; font-weight: 600; }
  .card { background: var(--color-surface); border: 1px solid var(--color-border); border-radius: var(--radius-lg); box-shadow: var(--shadow-md); padding: var(--space-6); max-width: 420px; }
  .card h4 { margin: var(--space-2) 0; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; }
  th, td { text-align: left; padding: 6px 8px; border-bottom: 1px solid var(--color-border); }
  .chip { display: inline-block; padding: 2px 8px; border-radius: var(--radius-sm); font-weight: 600; }
  .ok { color: var(--color-success); font-weight: 700; } .ko { color: var(--color-danger); font-weight: 700; }
  .type p { margin: var(--space-2) 0; }
  .themes { display: grid; grid-template-columns: repeat(auto-fit, minmax(560px, 1fr)); gap: var(--space-6); }
</style>
</head>
<body>
<header><h1>REPÚBLICA</h1><p>Design tokens · Liberdade • Evolução • Prosperidade</p></header>
<main>
  <section class="panel">
    <h2>Paleta</h2>
    <div class="grid">${Object.entries(palette)
      .map(([k, v]) => swatch(k, v))
      .join('')}</div>
  </section>
  <section class="panel type">
    <h2>Tipografia</h2>
    ${Object.entries(typography)
      .map(
        ([k, t]) =>
          `<p style="font-family:var(${k.startsWith('h') ? '--font-heading' : '--font-body'});font-size:${t.fontSize}px;line-height:${t.lineHeight};font-weight:${t.fontWeight}">${k} · ${t.fontSize}px — Uma República mais livre</p>`,
      )
      .join('')}
    <p class="h-editorial">Editorial · Cormorant Garamond</p>
  </section>
  <div class="themes">
    ${semanticPanel('light', 'Tema claro')}
    ${semanticPanel('dark', 'Tema escuro')}
  </div>
</main>
</body>
</html>
`;

// ── Escrita ───────────────────────────────────────────────────────────
mkdirSync(join(root, 'generated'), { recursive: true });
mkdirSync(join(root, 'src', 'generated'), { recursive: true });
writeFileSync(join(root, 'generated', 'tokens.css'), tokensCss);
writeFileSync(join(root, 'generated', 'theme.css'), themeCss);
writeFileSync(join(root, 'generated', 'preview.html'), previewHtml);
writeFileSync(join(root, 'src', 'generated', 'tokens.ts'), tokensTs);
console.warn('Tokens gerados em generated/ e src/generated/.');
