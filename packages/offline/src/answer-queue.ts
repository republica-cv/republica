import { ApiClientError } from '@republica/api-client';
import { backoffMs, type KeyValueStore, type SyncState, type SyncStatus } from './saved-sync';

/**
 * Respostas com fila offline (ADR-007, docs/synchronization.md: "só acrescentam;
 * rejeitadas se a sondagem ou consulta já fechou, com aviso"). Responder sem rede guarda a
 * resposta no dispositivo e envia-a quando a rede volta, por ordem e com espera crescente.
 * O servidor decide: se fechou entretanto, a resposta não conta e a pessoa é avisada.
 * Usada pelas sondagens (2.6c) e pelas consultas (2.7c).
 *
 * Privacidade: o que se respondeu só fica no dispositivo enquanto espera pelo envio;
 * depois fica apenas o resultado (enviada, fechada…), sem as respostas.
 */

/** Como terminou o envio de uma resposta. */
export type AnswerOutcome =
  'sent' | 'already_answered' | 'closed' | 'members_only' | 'out_of_scope' | 'rejected';

const REFUSALS: readonly AnswerOutcome[] = [
  'already_answered',
  'closed',
  'members_only',
  'out_of_scope',
];

interface QueuedAnswer<P> {
  /** A sondagem ou consulta. */
  id: string;
  payload: P;
  attempts: number;
  /** Não tentar antes deste instante (ms). */
  nextAttemptAt: number;
  lastFailure?: 'offline' | 'error';
}

interface PersistedState<P> {
  version: 2;
  queue: QueuedAnswer<P>[];
  /** id → resultado do último envio (sem as respostas). */
  outcomes: Record<string, AnswerOutcome>;
}

/** Formato da 2.6c (só sondagens): `{ pollId, optionIds }` em vez de `{ id, payload }`. */
interface PersistedV1 {
  version: 1;
  queue: (Omit<QueuedAnswer<unknown>, 'id' | 'payload'> & { pollId: string; optionIds: unknown })[];
  outcomes: Record<string, AnswerOutcome>;
}

/** Resultados guardados (os mais recentes); o resto já não interessa mostrar. */
const OUTCOMES_MAX = 50;

const isOffline = (error: unknown) =>
  error instanceof ApiClientError && error.code === 'NETWORK_ERROR';

/** Recusa definitiva (4xx que não se resolve repetindo) → resultado a mostrar. */
function refusal(error: unknown, subject: string): AnswerOutcome | null {
  if (!(error instanceof ApiClientError)) return null;
  if (error.status < 400 || error.status >= 500 || [401, 408, 429].includes(error.status)) {
    return null;
  }
  const issue = error.details.find((d) => d.path === subject)?.issue as AnswerOutcome | undefined;
  return issue && REFUSALS.includes(issue) ? issue : 'rejected';
}

export interface AnswerQueue<P> {
  /** Termina quando o estado guardado no dispositivo foi carregado. */
  ready: Promise<void>;
  /** A resposta a esta sondagem ou consulta ainda está à espera de envio. */
  isPending(id: string): boolean;
  /** Resultado do último envio (se houve). */
  outcome(id: string): AnswerOutcome | undefined;
  status(): SyncStatus;
  subscribe(listener: () => void): () => void;
  /** Guarda a resposta e tenta enviá-la já (sem rede, fica na fila). */
  answer(id: string, payload: P): Promise<void>;
  /** Envia o que está na fila (ao voltar a rede, ao abrir a app). */
  sync(): Promise<void>;
  /** Fim de sessão: apaga tudo deste dispositivo. */
  clear(): Promise<void>;
}

export function createAnswerQueue<P>(options: {
  store: KeyValueStore;
  /** Envia a resposta (ex.: `api.me.polls.answer`). */
  send: (id: string, payload: P) => Promise<unknown>;
  /** Chave no armazenamento do dispositivo. */
  key: string;
  /** Onde a API põe o motivo da recusa (`poll` ou `consultation`). */
  subject: string;
  now?: () => number;
  random?: () => number;
}): AnswerQueue<P> {
  const { store, send, key, subject } = options;
  const now = options.now ?? Date.now;
  const random = options.random ?? Math.random;
  const empty: PersistedState<P> = { version: 2, queue: [], outcomes: {} };

  let state = empty;
  let syncState: SyncState = 'idle';
  const listeners = new Set<() => void>();
  let running: Promise<void> | null = null;

  const notify = () => listeners.forEach((listener) => listener());
  const persist = () => store.setItem(key, JSON.stringify(state));

  const ready = (async () => {
    try {
      const raw = await store.getItem(key);
      const parsed = raw ? (JSON.parse(raw) as PersistedState<P> | PersistedV1) : null;
      if (parsed?.version === 2) state = parsed;
      else if (parsed?.version === 1) {
        state = {
          version: 2,
          outcomes: parsed.outcomes,
          queue: parsed.queue.map(({ pollId, optionIds, ...rest }) => ({
            ...rest,
            id: pollId,
            payload: optionIds as P,
          })),
        };
      }
    } catch {
      state = empty;
    }
    notify();
  })();

  function settle(id: string, outcome: AnswerOutcome) {
    const outcomes = Object.entries({ ...state.outcomes, [id]: outcome }).slice(-OUTCOMES_MAX);
    state = {
      ...state,
      // A resposta sai do dispositivo: fica só o resultado.
      queue: state.queue.filter((q) => q.id !== id),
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
        await send(item.id, item.payload);
        settle(item.id, 'sent');
      } catch (error) {
        const outcome = refusal(error, subject);
        if (outcome) {
          settle(item.id, outcome);
        } else {
          const attempts = item.attempts + 1;
          const lastFailure = isOffline(error) ? 'offline' : 'error';
          state = {
            ...state,
            queue: state.queue.map((q) =>
              q.id === item.id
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
    isPending: (id) => state.queue.some((q) => q.id === id),
    outcome: (id) => state.outcomes[id],
    status: () => ({ state: syncState, pending: state.queue.length }),
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    async answer(id, payload) {
      await ready;
      // Uma resposta por sondagem ou consulta: enquanto espera, não entra outra.
      if (state.queue.some((q) => q.id === id)) return;
      state = {
        ...state,
        queue: [...state.queue, { id, payload, attempts: 0, nextAttemptAt: 0 }],
        // O resultado anterior (ex.: falhou) deixa de valer para esta nova tentativa.
        outcomes: Object.fromEntries(Object.entries(state.outcomes).filter(([k]) => k !== id)),
      };
      await persist();
      notify();
      if (running) await running;
      await sync();
    },
    sync,
    async clear() {
      await ready;
      state = empty;
      syncState = 'idle';
      await store.removeItem(key);
      notify();
    },
  };
}
