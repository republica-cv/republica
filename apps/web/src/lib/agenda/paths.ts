/** Caminho de um evento na web (2.9b), com parâmetros opcionais (ex.: o resultado da inscrição). */
export const eventPath = (slug: string, query?: Record<string, string>) => {
  const params = new URLSearchParams(query).toString();
  return `/agenda/${encodeURIComponent(slug)}${params ? `?${params}` : ''}`;
};
