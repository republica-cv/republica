/** Território e Diáspora na web (3.3b). */
export const TERRITORY_PATH = '/territorio';
export const DIASPORA_PATH = '/diaspora';

export const islandPath = (island: string) => `${TERRITORY_PATH}/${encodeURIComponent(island)}`;
export const municipalityPath = (island: string, municipality: string) =>
  `${islandPath(island)}/${encodeURIComponent(municipality)}`;
/** O mesmo caminho de @republica/deep-links (`chapter`). */
export const chapterPath = (slug: string) =>
  `${TERRITORY_PATH}/nucleos/${encodeURIComponent(slug)}`;
/** O mesmo caminho de @republica/deep-links (`community`). */
export const communityPath = (slug: string) => `${DIASPORA_PATH}/${encodeURIComponent(slug)}`;
