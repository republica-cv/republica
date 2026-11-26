/** Página do voluntariado na web (2.10b). */
export const VOLUNTEER_PAGE = '/participar/voluntario';

/** Uma oportunidade, com parâmetros opcionais (ex.: o resultado da candidatura). */
export const opportunityPath = (slug: string, query?: Record<string, string>) => {
  const params = new URLSearchParams(query).toString();
  return `${VOLUNTEER_PAGE}/${encodeURIComponent(slug)}${params ? `?${params}` : ''}`;
};
