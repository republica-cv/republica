/**
 * Ícones da PWA e da app móvel a partir dos SVG oficiais (docs/brand/svg). Reprodutível:
 *   node scripts/brand/pwa-icons.mjs
 * Usa o Chromium do Playwright (já instalado para os E2E) para rasterizar o SVG.
 *
 * - icon-192.png, icon-512.png: ícone de app (fundo claro, símbolo fiel).
 * - maskable-512.png: símbolo a 60% dentro da zona segura (Android corta em círculo).
 * - apple-touch-icon.png (180): iOS.
 * - apps/mobile/assets: icon.png (1024, ícone da app), adaptive-icon.png (Android: símbolo a
 *   60% sobre fundo transparente; a cor de fundo vem do app.json), splash-icon.png e
 *   splash-icon-dark.png (símbolo invertido, para o arranque em modo escuro).
 */
import { mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const require = createRequire(join(root, 'apps', 'web', 'package.json'));
const { chromium } = require('@playwright/test');

const appIcon = readFileSync(join(root, 'docs/brand/svg/republica-app-icon.svg'), 'utf8');
const symbol = readFileSync(join(root, 'docs/brand/svg/republica-symbol.svg'), 'utf8');
const inverse = readFileSync(join(root, 'docs/brand/svg/republica-symbol-inverse.svg'), 'utf8');
const out = join(root, 'apps/web/public/icons');
const mobile = join(root, 'apps/mobile/assets');
mkdirSync(out, { recursive: true });
mkdirSync(mobile, { recursive: true });

const BACKGROUND = '#FFFFFB';
const page = (inner, background = BACKGROUND) =>
  `<!doctype html><html><body style="margin:0;background:${background}">${inner}</body></html>`;

/** Ícone de app: o SVG ocupa tudo. */
const full = (size) =>
  page(
    `<div style="width:${size}px;height:${size}px">${appIcon.replace('<svg ', `<svg width="${size}" height="${size}" `)}</div>`,
  );

/** Maskable: símbolo a 60% centrado (zona segura = círculo de 80%). */
const maskable = (size, background = BACKGROUND, svg = symbol) => {
  const s = Math.round(size * 0.6);
  return page(
    `<div style="width:${size}px;height:${size}px;display:flex;align-items:center;justify-content:center">${svg.replace('<svg ', `<svg width="${s}" height="${s}" preserveAspectRatio="xMidYMid meet" `)}</div>`,
    background,
  );
};

/** Símbolo a 60% sobre fundo transparente (Android adaptativo e ecrã de arranque). */
const transparent = (size) => maskable(size, 'transparent');
/** Versão invertida oficial, para o arranque em modo escuro. */
const transparentInverse = (size) => maskable(size, 'transparent', inverse);

const targets = [
  [join(out, 'icon-192.png'), 192, full],
  [join(out, 'icon-512.png'), 512, full],
  [join(out, 'maskable-512.png'), 512, maskable],
  [join(out, 'apple-touch-icon.png'), 180, full],
  [join(mobile, 'icon.png'), 1024, full],
  [join(mobile, 'adaptive-icon.png'), 1024, transparent],
  [join(mobile, 'splash-icon.png'), 512, transparent],
  [join(mobile, 'splash-icon-dark.png'), 512, transparentInverse],
];

const browser = await chromium.launch();
try {
  for (const [path, size, html] of targets) {
    const tab = await browser.newPage({ viewport: { width: size, height: size } });
    await tab.setContent(html(size));
    await tab.screenshot({
      path,
      omitBackground: html === transparent || html === transparentInverse,
    });
    await tab.close();
    console.warn(`gerado ${path.slice(root.length + 1)} (${size}×${size})`);
  }
} finally {
  await browser.close();
}
