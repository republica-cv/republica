/** Organizações na web (3B.5a). */
export const ORGANIZATIONS_PATH = '/organizacoes';
export const organizationPath = (slug: string) =>
  `${ORGANIZATIONS_PATH}/${encodeURIComponent(slug)}`;
