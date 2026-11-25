import type { ConsultationAnswer } from '@republica/validation';
import { createAnswerQueue, type AnswerOutcome, type AnswerQueue } from './answer-queue';
import type { KeyValueStore } from './saved-sync';

/**
 * Filas de respostas das sondagens (2.6c) e das consultas (2.7c), sobre a mesma fila
 * offline (./answer-queue): só muda o que se envia e onde a API põe o motivo da recusa.
 */

interface QueueOptions {
  store: KeyValueStore;
  key?: string;
  now?: () => number;
  random?: () => number;
}

/** O que a fila das sondagens precisa da API (`me.polls.answer`). */
export interface PollAnswerApi {
  answer(pollId: string, optionIds: string[]): Promise<unknown>;
}
export type PollAnswerOutcome = AnswerOutcome;
export type PollAnswers = AnswerQueue<string[]>;

export function createPollAnswers({ api, key, ...options }: QueueOptions & { api: PollAnswerApi }) {
  return createAnswerQueue<string[]>({
    ...options,
    send: (id, optionIds) => api.answer(id, optionIds),
    key: key ?? 'republica.polls.v1',
    subject: 'poll',
  });
}

/** O que a fila das consultas precisa da API (`me.consultations.answer`). */
export interface ConsultationAnswerApi {
  answer(consultationId: string, answers: ConsultationAnswer['answers']): Promise<unknown>;
}
export type ConsultationAnswers = AnswerQueue<ConsultationAnswer['answers']>;

export function createConsultationAnswers({
  api,
  key,
  ...options
}: QueueOptions & { api: ConsultationAnswerApi }) {
  return createAnswerQueue<ConsultationAnswer['answers']>({
    ...options,
    send: (id, answers) => api.answer(id, answers),
    key: key ?? 'republica.consultations.v1',
    subject: 'consultation',
  });
}
