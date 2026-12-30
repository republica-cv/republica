'use server';

import {
  createConsultation,
  updateConsultation,
} from '@republica/management/consultations/actions';
import type { EditorState } from '@republica/management/form';
import { runCommand } from '@republica/management/polls/actions';
import { authedApi } from '../auth/server';

/**
 * Consultas da plataforma (entregas 2.7b e 3B.7a): a lógica é a partilhada com o painel das
 * organizações (@republica/management); aqui só a API e o caminho deste painel.
 */
const BASE = '/consultas';
const api = async () => (await authedApi()).admin.consultations;

export async function createConsultationAction(prev: EditorState, form: FormData) {
  return createConsultation(await api(), BASE, prev, form);
}

export async function updateConsultationAction(prev: EditorState, form: FormData) {
  return updateConsultation(await api(), BASE, prev, form);
}

/** Publicar, fechar ou apagar: volta à página com o resultado no URL (sem JavaScript). */
export async function consultationCommandAction(form: FormData) {
  await runCommand(await api(), BASE, form);
}
