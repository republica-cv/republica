import 'server-only';
import { ApiClientError } from '@republica/api-client';
import { FIRST_ORGANIZATION_SLUG } from '@republica/deep-links';
import type { ConsultationFormData } from '@republica/management/components/consultation-screens';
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

/** Ilhas e concelhos (o território dos eventos); sem resposta da API, lista vazia. */
export async function loadTerritory() {
  return (await authedApi()).territory().catch(() => ({ regions: [] }));
}

/**
 * O formulário da consulta: ilhas e concelhos (âmbito) e as propostas da organização a que a
 * consulta se pode ligar. Por agora, só o Movimento Libertário tem propostas na plataforma
 * (as das outras organizações chegam com os módulos delas); a API confirma que a proposta é
 * da organização. Sem resposta da API, listas vazias.
 */
export async function loadConsultationFormData(slug: string): Promise<ConsultationFormData> {
  const api = await authedApi();
  const [territory, proposals] = await Promise.all([
    api.territory().catch(() => ({ regions: [] })),
    slug === FIRST_ORGANIZATION_SLUG
      ? api.proposals
          .list({ limit: 50 })
          .then((page) => page.data.map((p) => ({ id: p.id, title: p.title })))
          .catch(() => [])
      : Promise.resolve([]),
  ]);
  return { territory, proposals };
}
