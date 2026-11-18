import { tokens } from '@republica/design-system';
import { useColorScheme } from 'react-native';

/**
 * Tema da app a partir dos tokens da marca (ADR-008): as mesmas cores, tipografia e
 * espaçamentos da web, em claro e escuro, conforme o sistema.
 */
export type ThemeColors = { [K in keyof (typeof tokens.color)['light']]: string };

/** Fontes carregadas no arranque (ficheiros incluídos na app, sem rede). */
export const fonts = {
  heading: 'Sora_600SemiBold',
  body: 'Inter_400Regular',
  bodyStrong: 'Inter_600SemiBold',
  editorial: 'CormorantGaramond_600SemiBold',
} as const;

export const space = tokens.space;
export const radius = tokens.radius;
/** Área mínima de toque (WCAG 2.5.8 e guias iOS/Android). */
export const touchMin = tokens.touch.min;

type Variant = keyof typeof tokens.typography;

/** Tamanho e altura de linha (em pontos) de cada estilo de texto dos tokens. */
export function textStyle(variant: Variant) {
  const t = tokens.typography[variant];
  return { fontSize: t.fontSize, lineHeight: Math.round(t.fontSize * t.lineHeight) };
}

export function useTheme() {
  const scheme = useColorScheme();
  const name = scheme === 'dark' ? 'dark' : 'light';
  return { name, colors: tokens.color[name] as ThemeColors } as const;
}
