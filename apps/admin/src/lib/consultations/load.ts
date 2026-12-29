import 'server-only';
import { loadTerritory } from '../cms/load';

/**
 * O que o formulário da consulta precisa: ilhas e concelhos. As consultas da plataforma não
 * se ligam a propostas (as propostas são das organizações, 3B.7): a lista vai vazia.
 */
export async function loadConsultationFormData() {
  return { territory: await loadTerritory(), proposals: [] };
}
