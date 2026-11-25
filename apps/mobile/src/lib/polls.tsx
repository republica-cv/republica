import { createPollAnswers } from '@republica/offline';
import { createAnswerQueueContext } from './answer-queue';

/** Chave das sondagens na cache (o envio de uma resposta volta a pedi-las). */
export const POLLS_KEY = ['polls'] as const;

/** Respostas a sondagens com fila offline (entrega 2.6c; ver ./answer-queue). */
const polls = createAnswerQueueContext(
  'usePollAnswers',
  (store, api) =>
    createPollAnswers({
      store,
      api: { answer: (id, options) => api.me.polls.answer(id, options) },
    }),
  POLLS_KEY,
);

export const PollAnswersProvider = polls.Provider;
export const usePollAnswers = polls.useQueue;
