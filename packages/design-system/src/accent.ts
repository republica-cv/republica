import { contrastRatio } from './contrast';
import { tokens } from './generated/tokens';

/**
 * Tons acessíveis da cor de destaque de uma organização (ADR-019). A cor escolhida pode ter
 * pouco contraste; daqui saem variantes que passam WCAG AA nos dois temas, sem a organização
 * ter de pensar nisso:
 * - `text.light` / `text.dark`: texto e ligações (≥ 4,5 sobre os fundos de cada tema);
 * - `fill`: fundo de faixas e etiquetas, com `onFill` por cima (≥ 4,5).
 * A cor só se usa em cabeçalhos, etiquetas e no PDF, nunca no texto principal nem nos botões
 * de ação.
 */
export interface AccentTones {
  /** A cor escolhida (#RRGGBB, maiúsculas). */
  base: string;
  text: { light: string; dark: string };
  fill: string;
  onFill: string;
}

const AA = 4.5;
const light = tokens.color.light;
const dark = tokens.color.dark;
const LIGHT_BACKGROUNDS = [light['bg-primary'], light.surface, light['bg-secondary']];
const DARK_BACKGROUNDS = [dark['bg-primary'], dark.surface, dark['bg-secondary']];

const channels = (hex: string) =>
  [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
const toHex = (rgb: number[]) =>
  `#${rgb
    .map((c) =>
      Math.round(Math.min(255, Math.max(0, c)))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`.toUpperCase();

/** Mistura `hex` com preto (amount < 0) ou branco (amount > 0), de 0 a 1. */
function shade(hex: string, amount: number): string {
  const target = amount < 0 ? 0 : 255;
  const t = Math.abs(amount);
  return toHex(channels(hex).map((c) => c + (target - c) * t));
}

const worst = (fg: string, backgrounds: string[]) =>
  Math.min(...backgrounds.map((bg) => contrastRatio(fg, bg)));

/** Escurece (direction -1) ou clareia (+1) até passar o mínimo sobre todos os fundos. */
function until(hex: string, backgrounds: string[], direction: -1 | 1): string {
  for (let step = 0; step <= 20; step++) {
    const candidate = shade(hex, (direction * step) / 20);
    if (worst(candidate, backgrounds) >= AA) return candidate;
  }
  return direction < 0 ? '#000000' : '#FFFFFF';
}

export function accentTones(color: string): AccentTones {
  if (!/^#[0-9a-f]{6}$/i.test(color)) throw new Error(`Cor inválida: ${color}`);
  const base = color.toUpperCase();

  // Texto por cima da faixa: o que tiver mais contraste; se nenhum chegar a 4,5, ajusta-se
  // o fundo na direção que o favorece.
  const white = '#FFFFFF';
  const ink = light['text-primary'];
  const onFill = contrastRatio(white, base) >= contrastRatio(ink, base) ? white : ink;
  let fill = base;
  for (let step = 1; contrastRatio(onFill, fill) < AA && step <= 20; step++) {
    fill = shade(base, ((onFill === white ? -1 : 1) * step) / 20);
  }

  return {
    base,
    text: { light: until(base, LIGHT_BACKGROUNDS, -1), dark: until(base, DARK_BACKGROUNDS, 1) },
    fill,
    onFill,
  };
}

/**
 * Variáveis CSS com os tons, para as classes `org-text` e `org-band` de
 * `@republica/design-system/accent.css`. Sem cor, nada: ficam as cores da plataforma.
 */
export function accentVariables(
  color: string | null | undefined,
): Record<string, string> | undefined {
  if (!color) return undefined;
  const tones = accentTones(color);
  return {
    '--org-text-light': tones.text.light,
    '--org-text-dark': tones.text.dark,
    '--org-fill': tones.fill,
    '--org-on-fill': tones.onFill,
  };
}
