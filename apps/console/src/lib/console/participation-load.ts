import 'server-only';
import { ApiClientError } from '@republica/api-client';
import type { ConsultationFormData } from '@republica/management/components/consultation-screens';
import type { ConsoleOrganization } from '@republica/validation';
import { notFound } from 'next/navigation';
import { authedApi } from '../auth/server';

/** Um item do painel; não existe (ou é de outro dono): 404. */
export async function loadOr404<T>(load: () => Promise<T>): Promise<T> {
  try {
    return await load();
  } catch (e) {
    if (e instanceof ApiClientError && (e.status === 404 || e.code === 'VALIDATION_ERROR')) {
      notFound();
    }
    throw e;
  }
}

/**
 * O formulário das contas (3B.9b): os documentos publicados e públicos da organização, que
 * podem servir de suporte (a API só aceita esses), e se é um partido (com as regras da lei).
 * Sem resposta da API, sem documentos.
 */
export async function loadFinanceFormData(org: Pick<ConsoleOrganization, 'slug' | 'kind'>) {
  const documents = await (
    await authedApi()
  ).documents
    .list({ organization: org.slug, limit: 100 })
    .then((page) =>
      page.data
        .filter((d) => d.visibility === 'public')
        .map((d) => ({ slug: d.slug, title: d.title })),
    )
    .catch(() => []);
  return { documents, party: org.kind === 'party' };
}

/** Ilhas e concelhos (o território dos eventos); sem resposta da API, lista vazia. */
export async function loadTerritory() {
  return (await authedApi()).territory().catch(() => ({ regions: [] }));
}

/**
 * O formulário da consulta: ilhas e concelhos (âmbito) e as propostas publicadas da
 * organização a que a consulta se pode ligar (3B.8c); a API confirma que a proposta é da
 * organização. Sem resposta da API, listas vazias.
 */
export async function loadConsultationFormData(slug: string): Promise<ConsultationFormData> {
  const api = await authedApi();
  const [territory, proposals] = await Promise.all([
    api.territory().catch(() => ({ regions: [] })),
    api.proposals
      .list({ limit: 50, organization: slug })
      .then((page) => page.data.map((p) => ({ id: p.id, title: p.title })))
      .catch(() => []),
  ]);
  return { territory, proposals };
}
