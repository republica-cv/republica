import 'server-only';
import { createApiClient } from '@republica/api-client';
import { config } from '../config';

/**
 * Documentos publicados para escolher como suporte (rota pública da API: só o que já
 * está no site). Se a API falhar, a lista fica vazia (o campo é opcional).
 */
export async function loadPublishedDocuments(): Promise<{ slug: string; title: string }[]> {
  try {
    const api = createApiClient({ baseUrl: config.apiUrl, requestInit: { cache: 'no-store' } });
    const page = await api.documents.list({ limit: 100 });
    return page.data.map((d) => ({ slug: d.slug, title: d.title }));
  } catch {
    return [];
  }
}
