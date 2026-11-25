import type { AnswerQueue, KeyValueStore } from '@republica/offline';
import NetInfo from '@react-native-community/netinfo';
import { useQueryClient } from '@tanstack/react-query';
import kvStore from 'expo-sqlite/kv-store';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import { AppState } from 'react-native';
import { useApi } from './api';
import { useSession } from './session';

type Api = ReturnType<typeof useApi>;

/**
 * Fila offline de respostas no telemóvel (sondagens 2.6c, consultas 2.7c; ADR-007): sem
 * rede, a resposta fica no dispositivo (SQLite) e é enviada ao voltar a rede, ao voltar ao
 * primeiro plano ou ao entrar. Cada envio que termina volta a pedir os dados (`queryKey`).
 * Sem sessão, nada fica no dispositivo.
 */
export function createAnswerQueueContext<P>(
  name: string,
  create: (store: KeyValueStore, api: Api) => AnswerQueue<P>,
  queryKey: readonly string[],
) {
  const Context = createContext<AnswerQueue<P> | null>(null);
  /** Contador de mudanças: cada aviso muda o valor (o ecrã volta a ler a fila). */
  const versions = new WeakMap<AnswerQueue<P>, number>();

  function Provider({
    children,
    store = kvStore as KeyValueStore,
  }: {
    children: ReactNode;
    store?: KeyValueStore;
  }) {
    const { status } = useSession();
    const api = useApi();
    const client = useQueryClient();
    const signedIn = status === 'signedIn';
    const queue = useMemo(() => create(store, api), [store, api]);

    // Cada envio que termina (bem ou recusado) muda o conteúdo: volta a pedi-lo.
    useEffect(() => {
      let pending = queue.status().pending;
      return queue.subscribe(() => {
        const now = queue.status().pending;
        if (now < pending) void client.invalidateQueries({ queryKey });
        pending = now;
      });
    }, [queue, client]);

    useEffect(() => {
      if (status === 'signedOut') void queue.clear();
      if (!signedIn) return;
      void queue.sync();
      const appState = AppState.addEventListener('change', (s) => {
        if (s === 'active') void queue.sync();
      });
      const network = NetInfo.addEventListener((s) => {
        if (s.isConnected) void queue.sync();
      });
      return () => {
        appState.remove();
        network();
      };
    }, [queue, signedIn, status]);

    return <Context.Provider value={queue}>{children}</Context.Provider>;
  }

  /** A fila para os ecrãs (atualiza a cada mudança da fila ou dos resultados). */
  function useQueue() {
    const queue = useContext(Context);
    if (!queue) throw new Error(`${name}: fora do fornecedor`);
    const subscribe = useCallback(
      (listener: () => void) =>
        queue.subscribe(() => {
          versions.set(queue, (versions.get(queue) ?? 0) + 1);
          listener();
        }),
      [queue],
    );
    useSyncExternalStore(subscribe, () => versions.get(queue) ?? 0);
    return {
      status: queue.status(),
      isPending: queue.isPending,
      outcome: queue.outcome,
      answer: queue.answer,
      retry: queue.sync,
    };
  }

  return { Provider, useQueue };
}
