/** Caminho de um evento na web (2.9b), com parâmetros opcionais (ex.: o resultado da inscrição). */
import { webPath } from '@republica/deep-links';
export const eventPath = (slug: string, query?: Record<string, string>) => {
  const params = new URLSearchParams(query).toString();
  return `${webPath({ kind: 'event', slug })}${params ? `?${params}` : ''}`;
};
