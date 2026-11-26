/** Caminhos da Ágora na web (2.8b), com parâmetros opcionais (ex.: o resultado de uma ação). */
function withQuery(base: string, query?: Record<string, string>) {
  const params = new URLSearchParams(query).toString();
  return params ? `${base}?${params}` : base;
}

export const debatePath = (slug: string, query?: Record<string, string>) =>
  withQuery(`/agora/debates/${encodeURIComponent(slug)}`, query);

export const groupPath = (slug: string, query?: Record<string, string>) =>
  withQuery(`/agora/grupos/${encodeURIComponent(slug)}`, query);
