import { accentVariables } from '@republica/design-system';
import type { CSSProperties } from 'react';

/** Os tons acessíveis da cor da organização (ADR-019), para `org-text` e `org-band`. */
export const accentStyle = (color: string | null) =>
  accentVariables(color) as CSSProperties | undefined;
