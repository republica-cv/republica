'use server';

import type { EditorState } from '@republica/management/form';
import { createPoll, runCommand, updatePoll } from '@republica/management/polls/actions';
import { authedApi } from '../auth/server';

/**
 * Sondagens da plataforma (entregas 2.6b e 3B.7a): a lógica é a partilhada com o painel das
 * organizações (@republica/management); aqui só a API e o caminho deste painel.
 */
const BASE = '/sondagens';
const api = async () => (await authedApi()).admin.polls;

export async function createPollAction(prev: EditorState, form: FormData) {
  return createPoll(await api(), BASE, prev, form);
}

export async function updatePollAction(prev: EditorState, form: FormData) {
  return updatePoll(await api(), BASE, prev, form);
}

/** Publicar, fechar ou apagar: volta à página com o resultado no URL (sem JavaScript). */
export async function pollCommandAction(form: FormData) {
  await runCommand(await api(), BASE, form);
}
