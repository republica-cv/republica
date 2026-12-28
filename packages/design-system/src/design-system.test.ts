import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { accentTones, CONTRAST_PAIRS, contrastRatio, tokens } from './index';

const root = join(import.meta.dirname, '..');

describe('contrastRatio', () => {
  it('calcula os extremos conhecidos', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 5);
    expect(contrastRatio('#FFFFFF', '#FFFFFF')).toBeCloseTo(1, 5);
  });

  it('é simétrico', () => {
    expect(contrastRatio('#1261A0', '#FFFFFB')).toBeCloseTo(contrastRatio('#FFFFFB', '#1261A0'));
  });

  it('rejeita cores inválidas', () => {
    expect(() => contrastRatio('red', '#FFFFFF')).toThrow();
  });
});

describe.each(['light', 'dark'] as const)('contraste WCAG AA — tema %s', (themeName) => {
  const theme: Record<string, string> = tokens.color[themeName];

  it.each(CONTRAST_PAIRS.map((p) => [`${p.foreground} / ${p.background}`, p] as const))(
    '%s',
    (_label, { foreground, background, minimum }) => {
      const fg = theme[foreground];
      const bg = theme[background];
      expect(fg, `token inexistente: ${foreground}`).toBeDefined();
      expect(bg, `token inexistente: ${background}`).toBeDefined();
      expect(contrastRatio(fg ?? '', bg ?? '')).toBeGreaterThanOrEqual(minimum);
    },
  );
});

/** Mistura `fg` sobre `bg` com opacidade `a` (como `bg-positive/10` no Tailwind). */
function tint(fg: string, bg: string, a: number): string {
  const ch = (hex: string, i: number) => parseInt(hex.slice(i, i + 2), 16);
  return `#${[1, 3, 5]
    .map((i) =>
      Math.round(ch(fg, i) * a + ch(bg, i) * (1 - a))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
}

describe.each(['light', 'dark'] as const)(
  'etiquetas (texto sobre o próprio tinto) — %s',
  (themeName) => {
    const theme: Record<string, string> = tokens.color[themeName];
    it.each(['success', 'warning', 'danger', 'accent-secondary'])(
      '%s a 10 % sobre bg-primary, bg-secondary e surface: ≥ 4,5:1',
      (token) => {
        const fg = theme[token] ?? '';
        for (const surface of ['bg-primary', 'bg-secondary', 'surface']) {
          const bg = theme[surface] ?? '';
          expect(
            contrastRatio(fg, tint(fg, bg, 0.1)),
            `${token} sobre ${surface}`,
          ).toBeGreaterThanOrEqual(4.5);
        }
      },
    );
  },
);

describe('paleta oficial', () => {
  it('mantém os valores da folha Design System v1.0', () => {
    expect(tokens.color.palette).toMatchObject({
      terra: '#8B4E35',
      agua: '#1261A0',
      ar: '#68C5E8',
      fogo: '#E6532D',
      dourado: '#F3B43F',
      grafite: '#20252B',
      branco: '#FFFFFB',
    });
  });

  it('usa o dourado como CTA principal em ambos os temas (ADR-011)', () => {
    expect(tokens.color.light.accent).toBe('#F3B43F');
    expect(tokens.color.dark.accent).toBe('#F3B43F');
  });
});

describe('ficheiros gerados', () => {
  it('estão atualizados em relação a tokens/*.json', () => {
    const files = ['generated/tokens.css', 'generated/theme.css', 'src/generated/tokens.ts'];
    const before = files.map((f) => readFileSync(join(root, f), 'utf8'));
    execFileSync(process.execPath, [join(root, 'scripts', 'build-tokens.ts')], { stdio: 'pipe' });
    const after = files.map((f) => readFileSync(join(root, f), 'utf8'));
    expect(after, 'corre `pnpm --filter @republica/design-system build:tokens`').toEqual(before);
  });

  it('expõe todos os tokens semânticos da especificação como variáveis CSS', () => {
    const css = readFileSync(join(root, 'generated', 'tokens.css'), 'utf8');
    for (const name of [
      '--color-bg-primary',
      '--color-bg-secondary',
      '--color-surface',
      '--color-text-primary',
      '--color-text-secondary',
      '--color-accent',
      '--color-accent-secondary',
      '--color-border',
      '--color-success',
      '--color-warning',
      '--color-danger',
      '--font-heading',
      '--font-body',
      '--font-editorial',
      '--radius-sm',
      '--radius-xl',
      '--shadow-md',
      '--motion-fast',
      '--motion-slow',
    ]) {
      expect(css).toContain(`${name}:`);
    }
  });
});

describe('accentTones (cor das organizações, ADR-019)', () => {
  const light = tokens.color.light;
  const dark = tokens.color.dark;
  const AA = 4.5;
  const SAMPLES = [
    '#F3B43F',
    '#0B1B33',
    '#FFFF00',
    '#1261A0',
    '#E6532D',
    '#777777',
    '#FFFFFF',
    '#000000',
    '#00ff00',
  ];

  it.each(SAMPLES)('%s: texto, ligações e faixa passam WCAG AA nos dois temas', (color) => {
    const t = accentTones(color);
    for (const bg of [light['bg-primary'], light.surface, light['bg-secondary']]) {
      expect(contrastRatio(t.text.light, bg)).toBeGreaterThanOrEqual(AA);
    }
    for (const bg of [dark['bg-primary'], dark.surface, dark['bg-secondary']]) {
      expect(contrastRatio(t.text.dark, bg)).toBeGreaterThanOrEqual(AA);
    }
    expect(contrastRatio(t.onFill, t.fill)).toBeGreaterThanOrEqual(AA);
  });

  it('mantém a cor quando já tem contraste e normaliza em maiúsculas', () => {
    const t = accentTones('#0b1b33');
    expect(t.base).toBe('#0B1B33');
    expect(t.text.light).toBe('#0B1B33');
    expect(t.fill).toBe('#0B1B33');
    expect(t.onFill).toBe('#FFFFFF');
  });

  it('recusa cores que não sejam #RRGGBB', () => {
    expect(() => accentTones('azul')).toThrow();
  });
});
