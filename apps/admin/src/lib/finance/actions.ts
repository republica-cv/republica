'use server';

import type { EditorState } from '@republica/management/form';
import {
  createFinanceEntry,
  runFinanceCommand,
  updateFinanceEntry,
} from '@republica/management/finance/actions';
import { authedApi } from '../auth/server';

/**
 * Tesouraria da plataforma (entrega 3.2c, só as contas dela desde a 3B.9a): a lógica é a
 * partilhada com o painel das organizações (@republica/management); aqui só a API e o
 * caminho. A API garante os quatro olhos (quem prepara não confirma) e audita tudo.
 */

const BASE = '/financas';
const finance = async () => (await authedApi()).admin.finance;

export async function createFinanceAction(prev: EditorState, form: FormData) {
  return createFinanceEntry(await finance(), BASE, prev, form);
}

/** Guardar uma entrada por confirmar: quem guarda passa a ter preparado. */
export async function updateFinanceAction(prev: EditorState, form: FormData) {
  return updateFinanceEntry(await finance(), BASE, prev, form);
}

/** Confirmar, anular (com motivo) ou apagar: volta à página com o resultado no URL. */
export async function financeCommandAction(form: FormData) {
  await runFinanceCommand(await finance(), BASE, form);
}
