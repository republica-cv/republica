import 'server-only';
import { authedApi } from '../auth/server';
import { loadTerritory } from '../cms/load';

/**
 * O que o formulário da consulta precisa: ilhas e concelhos (âmbito) e as propostas a que
 * a consulta se pode ligar (as mais recentes). Sem resposta da API, listas vazias.
 */
export async function loadConsultationFormData() {
  const api = await authedApi();
  const [territory, proposals] = await Promise.all([
    loadTerritory(),
    api.cms.proposals
      .list({ limit: 100 })
      .then((page) => page.data.map((p) => ({ id: p.id, title: p.title })))
      .catch(() => []),
  ]);
  return { territory, proposals };
}
