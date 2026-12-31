import type { ContentPaths } from '@republica/management/cms/actions';

/** As secções de conteúdo de uma organização no painel dela. */
export const contentPaths = (slug: string): ContentPaths => ({
  proposals: `/${slug}/propostas`,
  posts: `/${slug}/noticias`,
  documents: `/${slug}/documentos`,
});
