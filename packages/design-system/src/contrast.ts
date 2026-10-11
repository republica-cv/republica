/**
 * Contraste WCAG 2.x entre duas cores hexadecimais (#RRGGBB).
 * https://www.w3.org/TR/WCAG22/#dfn-contrast-ratio
 */
export function relativeLuminance(hex: string): number {
  const match = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!match?.[1]) throw new Error(`Cor inválida: ${hex}`);
  const value = match[1];
  const [r, g, b] = [0, 2, 4].map((i) => {
    const channel = parseInt(value.slice(i, i + 2), 16) / 255;
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [relativeLuminance(a), relativeLuminance(b)].sort((x, y) => y - x) as [
    number,
    number,
  ];
  return (hi + 0.05) / (lo + 0.05);
}

/** 4.5 = texto normal; 3 = texto grande, ícones, bordas de foco e elementos gráficos. */
export type ContrastMinimum = 4.5 | 3;

export interface ContrastPair {
  foreground: string;
  background: string;
  minimum: ContrastMinimum;
  usage: string;
}

const SURFACES = ['bg-primary', 'bg-secondary', 'surface'] as const;

/** Pares de tokens semânticos que têm de cumprir WCAG AA em ambos os temas. */
export const CONTRAST_PAIRS: readonly ContrastPair[] = [
  ...SURFACES.flatMap((background) => [
    { foreground: 'text-primary', background, minimum: 4.5, usage: 'texto principal' } as const,
    { foreground: 'text-secondary', background, minimum: 4.5, usage: 'texto secundário' } as const,
    { foreground: 'accent-secondary', background, minimum: 4.5, usage: 'links' } as const,
    { foreground: 'success', background, minimum: 4.5, usage: 'texto de sucesso' } as const,
    { foreground: 'warning', background, minimum: 4.5, usage: 'texto de aviso' } as const,
    { foreground: 'danger', background, minimum: 4.5, usage: 'texto de erro' } as const,
    { foreground: 'focus', background, minimum: 3, usage: 'anel de foco' } as const,
    ...([1, 2, 3, 4, 5, 6] as const).map(
      (n) =>
        ({
          foreground: `category-${n}`,
          background,
          minimum: 3,
          usage: 'categoria (gráficos, ícones)',
        }) as const,
    ),
  ]),
  { foreground: 'text-on-accent', background: 'accent', minimum: 4.5, usage: 'botão principal' },
  {
    foreground: 'text-on-accent',
    background: 'accent-hover',
    minimum: 4.5,
    usage: 'botão principal (hover)',
  },
  { foreground: 'sidebar-text', background: 'sidebar-bg', minimum: 4.5, usage: 'sidebar' },
  {
    foreground: 'sidebar-text-muted',
    background: 'sidebar-bg',
    minimum: 4.5,
    usage: 'sidebar (secundário)',
  },
  {
    foreground: 'sidebar-text',
    background: 'sidebar-active',
    minimum: 4.5,
    usage: 'sidebar (item ativo)',
  },
];
