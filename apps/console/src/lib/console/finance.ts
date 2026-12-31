'use server';

import {
  createFinanceEntry,
  runFinanceCommand,
  updateFinanceEntry,
} from '@republica/management/finance/actions';
import type { EditorState } from '@republica/management/form';
import { slugSchema } from '@republica/validation';
import { redirect } from 'next/navigation';
import { authedApi } from '../auth/server';

/**
 * As contas de uma organização (3B.9b): a lógica é a partilhada com o painel da plataforma
 * (@republica/management); aqui só a API e o caminho de cada organização. A organização vem
 * do formulário e a API decide se a conta a pode gerir (a tesouraria e a direção, com o
 * segundo fator; suspensa ou arquivada: só leitura). Nos partidos, a API dá os avisos da lei.
 */

async function financeOf(form: FormData) {
  const slug = slugSchema.safeParse(form.get('slug'));
  if (!slug.success) redirect('/');
  const org = slug.data;
  return { api: (await authedApi()).console.finance(org), base: `/${org}/tesouraria` };
}

export async function createFinanceAction(prev: EditorState, form: FormData) {
  const { api, base } = await financeOf(form);
  return createFinanceEntry(api, base, prev, form);
}

/** Guardar uma entrada por confirmar: quem guarda passa a ter preparado. */
export async function updateFinanceAction(prev: EditorState, form: FormData) {
  const { api, base } = await financeOf(form);
  return updateFinanceEntry(api, base, prev, form);
}

/** Confirmar, anular (com motivo) ou apagar: volta à página com o resultado no URL. */
export async function financeCommandAction(form: FormData) {
  const { api, base } = await financeOf(form);
  await runFinanceCommand(api, base, form);
}
