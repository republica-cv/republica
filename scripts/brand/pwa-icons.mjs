/**
 * Ícones da PWA a partir dos SVG oficiais (docs/brand/svg). Reprodutível:
 *   node scripts/brand/pwa-icons.mjs
 * Usa o Chromium do Playwright (já instalado para os E2E) para rasterizar o SVG.
 *
 * - icon-192.png, icon-512.png: ícone de app (fundo claro, símbolo fiel).
 * - maskable-512.png: símbolo a 60% dentro da zona segura (Android corta em círculo).
 * - apple-touch-icon.png (180): iOS.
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
const out = join(root, 'apps/web/public/icons');
mkdirSync(out, { recursive: true });

const BACKGROUND = '#FFFFFB';
const page = (inner) =>
  `<!doctype html><html><body style="margin:0;background:${BACKGROUND}">${inner}</body></html>`;

/** Ícone de app: o SVG ocupa tudo. */
const full = (size) =>
  page(
    `<div style="width:${size}px;height:${size}px">${appIcon.replace('<svg ', `<svg width="${size}" height="${size}" `)}</div>`,
  );

/** Maskable: símbolo a 60% centrado (zona segura = círculo de 80%). */
const maskable = (size) => {
  const s = Math.round(size * 0.6);
  return page(
    `<div style="width:${size}px;height:${size}px;display:flex;align-items:center;justify-content:center">${symbol.replace('<svg ', `<svg width="${s}" height="${s}" preserveAspectRatio="xMidYMid meet" `)}</div>`,
  );
};

const targets = [
  ['icon-192.png', 192, full],
  ['icon-512.png', 512, full],
  ['maskable-512.png', 512, maskable],
  ['apple-touch-icon.png', 180, full],
];

const browser = await chromium.launch();
try {
  for (const [name, size, html] of targets) {
    const tab = await browser.newPage({ viewport: { width: size, height: size } });
    await tab.setContent(html(size));
    await tab.screenshot({ path: join(out, name), omitBackground: false });
    await tab.close();
    console.warn(`gerado ${name} (${size}×${size})`);
  }
} finally {
  await browser.close();
}
