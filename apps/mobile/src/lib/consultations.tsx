import { createConsultationAnswers } from '@republica/offline';
import { createAnswerQueueContext } from './answer-queue';

/** Chave das consultas na cache (o envio de uma resposta volta a pedi-las). */
export const CONSULTATIONS_KEY = ['consultations'] as const;

/** Respostas a consultas com fila offline (entrega 2.7c; ver ./answer-queue). */
const consultations = createAnswerQueueContext(
  'useConsultationAnswers',
  (store, api) =>
    createConsultationAnswers({
      store,
      api: { answer: (id, answers) => api.me.consultations.answer(id, answers) },
    }),
  CONSULTATIONS_KEY,
);

export const ConsultationAnswersProvider = consultations.Provider;
export const useConsultationAnswers = consultations.useQueue;
