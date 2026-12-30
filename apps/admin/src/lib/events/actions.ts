'use server';

import { createEvent, runEventCommand, updateEvent } from '@republica/management/events/actions';
import type { EditorState } from '@republica/management/form';
import { authedApi } from '../auth/server';

/**
 * Eventos da plataforma (entregas 2.9b e 3B.8a): a lógica é a partilhada com o painel das
 * organizações (@republica/management); aqui só a API e o caminho deste painel.
 */
const BASE = '/eventos';
const api = async () => (await authedApi()).admin.events;

export async function createEventAction(prev: EditorState, form: FormData) {
  return createEvent(await api(), BASE, prev, form);
}

export async function updateEventAction(prev: EditorState, form: FormData) {
  return updateEvent(await api(), BASE, prev, form);
}

/** Publicar, cancelar (com motivo) ou apagar: volta à página com o resultado no URL. */
export async function eventCommandAction(form: FormData) {
  await runEventCommand(await api(), BASE, form);
}
