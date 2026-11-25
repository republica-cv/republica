import { createPollAnswers, type KeyValueStore, type PollAnswers } from '@republica/offline';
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

/** Chave das sondagens na cache (o envio de uma resposta volta a pedi-las). */
export const POLLS_KEY = ['polls'] as const;

/**
 * Respostas a sondagens com fila offline (entrega 2.6c, ADR-007): sem rede, a resposta
 * fica no dispositivo e é enviada ao voltar a rede, ao voltar ao primeiro plano ou ao
 * entrar. Sem sessão, nada fica no dispositivo.
 */
const PollAnswersContext = createContext<PollAnswers | null>(null);

export function PollAnswersProvider({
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

  const answers = useMemo(
    () =>
      createPollAnswers({
        store,
        api: { answer: (id, options) => api.me.polls.answer(id, options) },
      }),
    [store, api],
  );

  // Cada envio que termina (bem ou recusado) muda a sondagem: volta a pedi-la.
  useEffect(() => {
    let pending = answers.status().pending;
    return answers.subscribe(() => {
      const now = answers.status().pending;
      if (now < pending) void client.invalidateQueries({ queryKey: POLLS_KEY });
      pending = now;
    });
  }, [answers, client]);

  useEffect(() => {
    if (status === 'signedOut') void answers.clear();
    if (!signedIn) return;
    void answers.sync();
    const appState = AppState.addEventListener('change', (s) => {
      if (s === 'active') void answers.sync();
    });
    const network = NetInfo.addEventListener((s) => {
      if (s.isConnected) void answers.sync();
    });
    return () => {
      appState.remove();
      network();
    };
  }, [answers, signedIn, status]);

  return <PollAnswersContext.Provider value={answers}>{children}</PollAnswersContext.Provider>;
}

/** Contador de mudanças por fila: cada aviso muda o valor (o ecrã volta a ler a fila). */
const versions = new WeakMap<PollAnswers, number>();

/** Fila de respostas para os ecrãs (atualiza a cada mudança da fila ou dos resultados). */
export function usePollAnswers() {
  const answers = useContext(PollAnswersContext);
  if (!answers) throw new Error('usePollAnswers fora do PollAnswersProvider');
  const subscribe = useCallback(
    (listener: () => void) =>
      answers.subscribe(() => {
        versions.set(answers, (versions.get(answers) ?? 0) + 1);
        listener();
      }),
    [answers],
  );
  useSyncExternalStore(subscribe, () => versions.get(answers) ?? 0);
  return {
    status: answers.status(),
    isPending: answers.isPending,
    outcome: answers.outcome,
    answer: answers.answer,
    retry: answers.sync,
  };
}
