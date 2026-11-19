import { ApiClientError } from '@republica/api-client';
import type {
  Preferences,
  SavedItem,
  SavedItemRef,
  SavedTargetType,
  SyncChanges,
} from '@republica/validation';

/**
 * Itens guardados e preferências sincronizados entre dispositivos (ADR-007,
 * docs/synchronization.md). O servidor é a autoridade; aqui fica a cópia local, a fila
 * de ações por enviar e o cursor do último pull.
 *
 * - Guardar/retirar atualiza logo o ecrã (otimista) e entra na fila.
 * - A fila envia por ordem; sem rede ou com erro do servidor tenta de novo com espera
 *   crescente (com variação aleatória, até 1 h); uma recusa definitiva (4xx) desfaz a
 *   ação no ecrã.
 * - O pull aplica o que mudou noutros dispositivos, sem desfazer ações ainda na fila.
 */

/** Armazenamento chave-valor da plataforma (SQLite no mobile, IndexedDB na web…). */
export interface KeyValueStore {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

/** O que a sincronização precisa da API (`@republica/api-client`). */
export interface SyncApi {
  save(targetType: SavedTargetType, targetId: string): Promise<SavedItem>;
  remove(targetType: SavedTargetType, targetId: string): Promise<unknown>;
  changes(since?: string): Promise<SyncChanges>;
}

export type SyncState = 'idle' | 'syncing' | 'offline' | 'error';
export interface SyncStatus {
  state: SyncState;
  /** Ações à espera de envio. */
  pending: number;
}

interface QueuedOp extends SavedItemRef {
  id: string;
  kind: 'save' | 'remove';
  attempts: number;
  /** Não tentar antes deste instante (ms). */
  nextAttemptAt: number;
  /** Motivo da última falha (o estado visível enquanto espera pela próxima tentativa). */
  lastFailure?: 'offline' | 'error';
}

interface PersistedState {
  version: 1;
  cursor: string | null;
  items: SavedItem[];
  preferences: Preferences | null;
  queue: QueuedOp[];
}

const EMPTY: PersistedState = { version: 1, cursor: null, items: [], preferences: null, queue: [] };
const MAX_BACKOFF_MS = 60 * 60 * 1000;

const keyOf = (ref: SavedItemRef) => `${ref.targetType}:${ref.targetId}`;

/** Espera exponencial com variação aleatória (evita que todos os dispositivos repitam juntos). */
export function backoffMs(attempts: number, random: () => number = Math.random): number {
  const base = Math.min(MAX_BACKOFF_MS, 1000 * 2 ** Math.min(attempts, 30));
  return Math.round(base * (0.5 + random() * 0.5));
}

/** Recusa definitiva: 4xx que não se resolve repetindo (sessão, limite e timeout repetem). */
function isDefinitive(error: unknown): boolean {
  if (!(error instanceof ApiClientError)) return false;
  return error.status >= 400 && error.status < 500 && ![401, 408, 429].includes(error.status);
}

const isOffline = (error: unknown) =>
  error instanceof ApiClientError && error.code === 'NETWORK_ERROR';

export interface SavedSync {
  /** Termina quando o estado guardado no dispositivo foi carregado. */
  ready: Promise<void>;
  items(): SavedItem[];
  isSaved(ref: SavedItemRef): boolean;
  preferences(): Preferences | null;
  status(): SyncStatus;
  subscribe(listener: () => void): () => void;
  /** Guardar (com título e slug, para mostrar já) ou retirar. */
  setSaved(item: SavedItemRef & Pick<SavedItem, 'title' | 'slug'>, saved: boolean): Promise<void>;
  /** Envia a fila e depois pede as alterações desde o último cursor. */
  sync(): Promise<void>;
  /** Fim de sessão ou revogação: apaga tudo deste dispositivo. */
  clear(): Promise<void>;
}

export function createSavedSync(options: {
  store: KeyValueStore;
  api: SyncApi;
  /** Chave no armazenamento (uma por utilizador não é preciso: sair apaga tudo). */
  key?: string;
  now?: () => number;
  random?: () => number;
  newId?: () => string;
}): SavedSync {
  const { store, api } = options;
  const storageKey = options.key ?? 'republica.sync.v1';
  const now = options.now ?? Date.now;
  const random = options.random ?? Math.random;
  const newId =
    options.newId ?? (() => `${now().toString(36)}-${random().toString(36).slice(2, 10)}`);

  let state: PersistedState = EMPTY;
  let syncState: SyncState = 'idle';
  const listeners = new Set<() => void>();
  let running: Promise<void> | null = null;
  let again = false;

  const notify = () => listeners.forEach((listener) => listener());
  const persist = () => store.setItem(storageKey, JSON.stringify(state));

  const ready = (async () => {
    try {
      const raw = await store.getItem(storageKey);
      const parsed = raw ? (JSON.parse(raw) as PersistedState) : null;
      // Formato desconhecido (versão antiga ou corrompido): recomeça com um pull completo.
      if (parsed?.version === 1) state = parsed;
    } catch {
      state = EMPTY;
    }
    notify();
  })();

  const pendingFor = (ref: SavedItemRef) => state.queue.find((op) => keyOf(op) === keyOf(ref));

  function withItem(item: SavedItem) {
    const rest = state.items.filter((i) => keyOf(i) !== keyOf(item));
    return [item, ...rest];
  }
  const withoutItem = (ref: SavedItemRef) => state.items.filter((i) => keyOf(i) !== keyOf(ref));

  /** Envia a fila por ordem; pára no primeiro envio que tem de esperar. */
  async function flush(): Promise<boolean> {
    while (state.queue.length > 0) {
      const op = state.queue[0];
      if (!op) break;
      if (op.nextAttemptAt > now()) {
        syncState = op.lastFailure ?? 'error';
        notify();
        return false;
      }
      try {
        if (op.kind === 'save') {
          const saved = await api.save(op.targetType, op.targetId);
          // Só aplica se, entretanto, a pessoa não retirou o item.
          if (!state.queue.some((o) => o.id !== op.id && keyOf(o) === keyOf(op))) {
            state = { ...state, items: withItem(saved) };
          }
        } else {
          await api.remove(op.targetType, op.targetId);
        }
        state = { ...state, queue: state.queue.filter((o) => o.id !== op.id) };
      } catch (error) {
        if (isDefinitive(error)) {
          // Recusada (ex.: deixou de ser pública): desfaz no ecrã e segue para a próxima.
          state = {
            ...state,
            queue: state.queue.filter((o) => o.id !== op.id),
            items: op.kind === 'save' ? withoutItem(op) : state.items,
          };
        } else {
          const attempts = op.attempts + 1;
          const lastFailure = isOffline(error) ? 'offline' : 'error';
          state = {
            ...state,
            queue: state.queue.map((o) =>
              o.id === op.id
                ? {
                    ...o,
                    attempts,
                    lastFailure,
                    nextAttemptAt: now() + backoffMs(attempts, random),
                  }
                : o,
            ),
          };
          syncState = lastFailure;
          await persist();
          notify();
          return false;
        }
      }
      await persist();
      notify();
    }
    return true;
  }

  /** Aplica as alterações do servidor, sem desfazer ações ainda na fila. */
  function apply(changes: SyncChanges) {
    let items = state.cursor === null ? [] : state.items;
    for (const ref of changes.saved.deletes) {
      if (pendingFor(ref)?.kind !== 'save') items = items.filter((i) => keyOf(i) !== keyOf(ref));
    }
    for (const item of changes.saved.upserts) {
      if (pendingFor(item)?.kind === 'remove') continue;
      items = [item, ...items.filter((i) => keyOf(i) !== keyOf(item))];
    }
    if (state.cursor === null) {
      // Estado completo: mantém o que ainda está por enviar.
      for (const op of state.queue) {
        const local = state.items.find((i) => keyOf(i) === keyOf(op));
        if (op.kind === 'save' && local && !items.some((i) => keyOf(i) === keyOf(op))) {
          items = [local, ...items];
        }
      }
    }
    items.sort((a, b) => b.savedAt.localeCompare(a.savedAt));
    state = {
      ...state,
      items,
      cursor: changes.cursor,
      preferences: changes.preferences ?? state.preferences,
    };
  }

  async function runOnce() {
    syncState = 'syncing';
    notify();
    if (!(await flush())) return;
    try {
      apply(await api.changes(state.cursor ?? undefined));
      syncState = 'idle';
      await persist();
    } catch (error) {
      syncState = isOffline(error) ? 'offline' : 'error';
    }
    notify();
  }

  async function sync() {
    await ready;
    if (running) {
      again = true;
      return running;
    }
    running = (async () => {
      do {
        again = false;
        await runOnce();
      } while (again);
    })().finally(() => {
      running = null;
    });
    return running;
  }

  return {
    ready,
    items: () => state.items,
    isSaved: (ref) => state.items.some((i) => keyOf(i) === keyOf(ref)),
    preferences: () => state.preferences,
    status: () => ({ state: syncState, pending: state.queue.length }),
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    async setSaved(item, saved) {
      await ready;
      const ref = { targetType: item.targetType, targetId: item.targetId };
      // Ações seguidas sobre o mesmo item: só a última vai para a fila.
      const queue = state.queue.filter((op) => keyOf(op) !== keyOf(ref) || op.attempts > 0);
      queue.push({
        ...ref,
        id: newId(),
        kind: saved ? 'save' : 'remove',
        attempts: 0,
        nextAttemptAt: 0,
      });
      state = {
        ...state,
        queue,
        items: saved
          ? withItem({ ...item, savedAt: new Date(now()).toISOString() })
          : withoutItem(ref),
      };
      await persist();
      notify();
      void sync();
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
