import 'server-only';
import { ApiClientError } from '@republica/api-client';
import { PUBLIC_PROPOSAL_STATUSES, type ProposalStatus } from '@republica/validation';
import { notFound } from 'next/navigation';
import { authedApi } from '../auth/server';
import { config } from '../config';

/** Carrega um conteúdo do CMS; 404 da API (inexistente ou sem acesso) → página 404. */
export async function loadOr404<T>(load: () => Promise<T>): Promise<T> {
  try {
    return await load();
  } catch (error) {
    if (error instanceof ApiClientError && error.code === 'NOT_FOUND') notFound();
    throw error;
  }
}

/** Ilhas e concelhos (rota pública da API) para o campo "concelho". */
export async function loadTerritory() {
  try {
    return await (await authedApi()).territory();
  } catch {
    return { regions: [] };
  }
}

/** Ligações para o conteúdo no site público (só quando já é visível). */
export const publicUrl = {
  proposal: (p: { slug: string; status: ProposalStatus; publishedAt: string | null }) =>
    p.publishedAt && (PUBLIC_PROPOSAL_STATUSES as readonly string[]).includes(p.status)
      ? `${config.webUrl}/propostas/${p.slug}`
      : null,
  post: (p: { slug: string; type: 'news' | 'article'; status: string }) =>
    p.status === 'published'
      ? `${config.webUrl}/media/${p.type === 'news' ? 'noticias' : 'artigos'}/${p.slug}`
      : null,
  document: (d: { slug: string; status: string }) =>
    d.status === 'published' ? `${config.webUrl}/documentos/${d.slug}` : null,
};
