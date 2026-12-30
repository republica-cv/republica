'use server';

import {
  createConsultation,
  updateConsultation,
} from '@republica/management/consultations/actions';
import { createEvent, runEventCommand, updateEvent } from '@republica/management/events/actions';
import type { EditorState } from '@republica/management/form';
import { createPoll, runCommand, updatePoll } from '@republica/management/polls/actions';
import { slugSchema } from '@republica/validation';
import { redirect } from 'next/navigation';
import { authedApi } from '../auth/server';

/**
 * Sondagens, consultas (3B.7b) e eventos (3B.8b) de uma organização: a lógica é a partilhada com o painel da
 * plataforma (@republica/management); aqui só a API e o caminho de cada organização. A
 * organização vem do formulário e a API decide se a conta a pode gerir (a direção e os
 * editores dela, com o segundo fator; suspensa ou arquivada: só leitura).
 */

function slugOf(form: FormData) {
  const slug = slugSchema.safeParse(form.get('slug'));
  if (!slug.success) redirect('/');
  return slug.data;
}

async function pollsOf(form: FormData) {
  const slug = slugOf(form);
  return { api: (await authedApi()).console.polls(slug), base: `/${slug}/sondagens` };
}

async function consultationsOf(form: FormData) {
  const slug = slugOf(form);
  return {
    api: (await authedApi()).console.consultations(slug),
    base: `/${slug}/consultas`,
  };
}

export async function createPollAction(prev: EditorState, form: FormData) {
  const { api, base } = await pollsOf(form);
  return createPoll(api, base, prev, form);
}

export async function updatePollAction(prev: EditorState, form: FormData) {
  const { api, base } = await pollsOf(form);
  return updatePoll(api, base, prev, form);
}

/** Publicar, fechar ou apagar: volta à página com o resultado no URL (sem JavaScript). */
export async function pollCommandAction(form: FormData) {
  const { api, base } = await pollsOf(form);
  await runCommand(api, base, form);
}

export async function createConsultationAction(prev: EditorState, form: FormData) {
  const { api, base } = await consultationsOf(form);
  return createConsultation(api, base, prev, form);
}

export async function updateConsultationAction(prev: EditorState, form: FormData) {
  const { api, base } = await consultationsOf(form);
  return updateConsultation(api, base, prev, form);
}

export async function consultationCommandAction(form: FormData) {
  const { api, base } = await consultationsOf(form);
  await runCommand(api, base, form);
}

async function eventsOf(form: FormData) {
  const slug = slugOf(form);
  return { api: (await authedApi()).console.events(slug), base: `/${slug}/eventos` };
}

export async function createEventAction(prev: EditorState, form: FormData) {
  const { api, base } = await eventsOf(form);
  return createEvent(api, base, prev, form);
}

export async function updateEventAction(prev: EditorState, form: FormData) {
  const { api, base } = await eventsOf(form);
  return updateEvent(api, base, prev, form);
}

/** Publicar, cancelar (com motivo) ou apagar: volta à página com o resultado no URL. */
export async function eventCommandAction(form: FormData) {
  const { api, base } = await eventsOf(form);
  await runEventCommand(api, base, form);
}
