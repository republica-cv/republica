import { ApiClientError } from '@republica/api-client';
import { backoffMs, type KeyValueStore, type SyncState, type SyncStatus } from './saved-sync';

/**
 * Respostas a sondagens com fila offline (ADR-007, docs/synchronization.md: "só
 * acrescentam; rejeitadas se a sondagem já fechou, com aviso"). Responder sem rede guarda
 * a resposta no dispositivo e envia-a quando a rede volta, por ordem e com espera
 * crescente. O servidor decide: se a sondagem fechou entretanto, a resposta não conta e a
 * pessoa é avisada.
 *
 * Privacidade: as opções escolhidas só ficam no dispositivo enquanto esperam pelo envio;
 * depois fica apenas o resultado (enviada, fechada…), sem o que se respondeu.
 */

/** O que a fila precisa da API (`@republica/api-client`: `me.polls.answer`). */
export interface PollAnswerApi {
  answer(pollId: string, optionIds: string[]): Promise<unknown>;
}

/** Como terminou o envio de uma resposta. */
export type PollAnswerOutcome =
  'sent' | 'already_answered' | 'closed' | 'members_only' | 'rejected';

interface QueuedAnswer {
  pollId: string;
  optionIds: string[];
  attempts: number;
  /** Não tentar antes deste instante (ms). */
  nextAttemptAt: number;
  lastFailure?: 'offline' | 'error';
}

interface PersistedState {
  version: 1;
  queue: QueuedAnswer[];
  /** pollId → resultado do último envio (sem as opções). */
  outcomes: Record<string, PollAnswerOutcome>;
}

const EMPTY: PersistedState = { version: 1, queue: [], outcomes: {} };
/** Resultados guardados (os mais recentes); o resto já não interessa mostrar. */
const OUTCOMES_MAX = 50;

const isOffline = (error: unknown) =>
  error instanceof ApiClientError && error.code === 'NETWORK_ERROR';

/** Recusa definitiva (4xx que não se resolve repetindo) → resultado a mostrar. */
function refusal(error: unknown): PollAnswerOutcome | null {
  if (!(error instanceof ApiClientError)) return null;
  if (error.status < 400 || error.status >= 500 || [401, 408, 429].includes(error.status)) {
    return null;
  }
  const issue = error.details.find((d) => d.path === 'poll')?.issue;
  if (issue === 'closed' || issue === 'already_answered' || issue === 'members_only') return issue;
  return 'rejected';
}

export interface PollAnswers {
  /** Termina quando o estado guardado no dispositivo foi carregado. */
  ready: Promise<void>;
  /** A resposta a esta sondagem ainda está à espera de envio. */
  isPending(pollId: string): boolean;
  /** Resultado do último envio para esta sondagem (se houve). */
  outcome(pollId: string): PollAnswerOutcome | undefined;
  status(): SyncStatus;
  subscribe(listener: () => void): () => void;
  /** Guarda a resposta e tenta enviá-la já (sem rede, fica na fila). */
  answer(pollId: string, optionIds: string[]): Promise<void>;
  /** Envia o que está na fila (ao voltar a rede, ao abrir a app). */
  sync(): Promise<void>;
  /** Fim de sessão: apaga tudo deste dispositivo. */
  clear(): Promise<void>;
}

export function createPollAnswers(options: {
  store: KeyValueStore;
  api: PollAnswerApi;
  key?: string;
  now?: () => number;
  random?: () => number;
}): PollAnswers {
  const { store, api } = options;
  const storageKey = options.key ?? 'republica.polls.v1';
  const now = options.now ?? Date.now;
  const random = options.random ?? Math.random;

  let state: PersistedState = EMPTY;
  let syncState: SyncState = 'idle';
  const listeners = new Set<() => void>();
  let running: Promise<void> | null = null;

  const notify = () => listeners.forEach((listener) => listener());
  const persist = () => store.setItem(storageKey, JSON.stringify(state));

  const ready = (async () => {
    try {
      const raw = await store.getItem(storageKey);
      const parsed = raw ? (JSON.parse(raw) as PersistedState) : null;
      if (parsed?.version === 1) state = parsed;
    } catch {
      state = EMPTY;
    }
    notify();
  })();

  function settle(pollId: string, outcome: PollAnswerOutcome) {
    const outcomes = Object.entries({ ...state.outcomes, [pollId]: outcome }).slice(-OUTCOMES_MAX);
    state = {
      ...state,
      // A resposta sai do dispositivo: fica só o resultado.
      queue: state.queue.filter((q) => q.pollId !== pollId),
      outcomes: Object.fromEntries(outcomes),
    };
  }

  /** Envia a fila por ordem; pára no primeiro envio que tem de esperar. */
  async function flush() {
    while (state.queue.length > 0) {
      const item = state.queue[0];
      if (!item) break;
      if (item.nextAttemptAt > now()) {
        syncState = item.lastFailure ?? 'error';
        notify();
        return;
      }
      try {
        await api.answer(item.pollId, item.optionIds);
        settle(item.pollId, 'sent');
      } catch (error) {
        const outcome = refusal(error);
        if (outcome) {
          settle(item.pollId, outcome);
        } else {
          const attempts = item.attempts + 1;
          const lastFailure = isOffline(error) ? 'offline' : 'error';
          state = {
            ...state,
            queue: state.queue.map((q) =>
              q.pollId === item.pollId
                ? {
                    ...q,
                    attempts,
                    lastFailure,
                    nextAttemptAt: now() + backoffMs(attempts, random),
                  }
                : q,
            ),
          };
          syncState = lastFailure;
          await persist();
          notify();
          return;
        }
      }
      await persist();
      notify();
    }
    syncState = 'idle';
    notify();
  }

  async function sync() {
    await ready;
    if (running) return running;
    running = flush().finally(() => {
      running = null;
    });
    return running;
  }

  return {
    ready,
    isPending: (pollId) => state.queue.some((q) => q.pollId === pollId),
    outcome: (pollId) => state.outcomes[pollId],
    status: () => ({ state: syncState, pending: state.queue.length }),
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    async answer(pollId, optionIds) {
      await ready;
      // Uma resposta por sondagem: enquanto espera, não entra outra.
      if (state.queue.some((q) => q.pollId === pollId)) return;
      state = {
        ...state,
        queue: [...state.queue, { pollId, optionIds, attempts: 0, nextAttemptAt: 0 }],
        // O resultado anterior (ex.: falhou) deixa de valer para esta nova tentativa.
        outcomes: Object.fromEntries(
          Object.entries(state.outcomes).filter(([id]) => id !== pollId),
        ),
      };
      await persist();
      notify();
      if (running) await running;
      await sync();
    },
    sync,
    async clear() {
      await ready;
      state = EMPTY;
      syncState = 'idle';
      await store.removeItem(storageKey);
      notify();
    },
  };
}
