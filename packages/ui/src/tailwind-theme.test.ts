import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { compile } from '@tailwindcss/node';
import { describe, expect, it } from 'vitest';

/**
 * Garante que as classes que dependem do tema da REPÚBLICA (cores semânticas, tipografia,
 * fontes, easing) existem mesmo no Tailwind v4. Apanha gralhas como `bg-bramd` ou um token
 * removido do design system, que os testes em jsdom não detetam.
 */
const root = join(import.meta.dirname, '..');
const componentsDir = join(root, 'src', 'components');

const THEME_CLASS =
  /(?:^|:)(?:bg|text|border|outline|ring|fill|stroke)-(?:canvas|canvas-subtle|card|fg|fg-muted|on-brand|brand|brand-hover|link|line|focus-ring|positive|caution|negative|sidebar[\w-]*|cat-\d|h[1-6]|body|body-lg|body-sm|caption)(?:\/\d+)?$|(?:^|:)(?:font-(?:heading|body|editorial)|ease-standard)$/;

function themeClassesUsedInComponents(): string[] {
  const candidates = new Set<string>();
  for (const file of readdirSync(componentsDir)) {
    const source = readFileSync(join(componentsDir, file), 'utf8');
    for (const literal of source.match(/'[^'\n]*'|"[^"\n]*"/g) ?? []) {
      for (const token of literal.slice(1, -1).split(/\s+/)) {
        if (THEME_CLASS.test(token)) candidates.add(token);
      }
    }
  }
  return [...candidates].sort();
}

describe('tema Tailwind v4', () => {
  it('gera todas as classes de tema usadas pelos componentes', async () => {
    const classes = themeClassesUsedInComponents();
    expect(classes.length).toBeGreaterThan(10);

    const compiler = await compile(
      "@import 'tailwindcss';\n@import '@republica/design-system/theme.css';",
      { base: root, onDependency: () => undefined },
    );
    const css = compiler.build(classes);

    const missing = classes.filter((cls) => {
      const selector = `.${cls.replace(/[:/]/g, (c) => `\\${c}`)}`;
      return !css.includes(selector);
    });
    expect(missing).toEqual([]);
  });
});
