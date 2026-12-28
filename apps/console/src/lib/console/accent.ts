import { accentTones } from '@republica/design-system';
import type { CSSProperties } from 'react';

/**
 * Variáveis CSS com os tons acessíveis da cor da organização (ADR-019), para as classes
 * `org-text` e `org-band` (globals.css). Sem cor, ficam as da plataforma.
 */
export function accentStyle(color: string | null): CSSProperties | undefined {
  if (!color) return undefined;
  const tones = accentTones(color);
  return {
    '--org-text-light': tones.text.light,
    '--org-text-dark': tones.text.dark,
    '--org-fill': tones.fill,
    '--org-on-fill': tones.onFill,
  } as CSSProperties;
}
