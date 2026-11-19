import { createSavedSync, type KeyValueStore, type SavedSync } from '@republica/offline';
import NetInfo from '@react-native-community/netinfo';
import kvStore from 'expo-sqlite/kv-store';
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import { AppState } from 'react-native';
import { useApi } from './api';
import { useSession } from './session';

/**
 * Itens guardados sincronizados entre dispositivos (ADR-007, docs/synchronization.md):
 * cópia local em SQLite, fila de ações por enviar e pull incremental. Sincroniza ao
 * entrar, ao voltar ao primeiro plano e quando a rede regressa. Sem sessão, nada fica no
 * dispositivo.
 */
const SavedContext = createContext<SavedSync | null>(null);

export function SavedProvider({
  children,
  store = kvStore as KeyValueStore,
}: {
  children: ReactNode;
  store?: KeyValueStore;
}) {
  const { status } = useSession();
  const api = useApi();
  const signedIn = status === 'signedIn';

  const sync = useMemo(
    () =>
      createSavedSync({
        store,
        api: {
          save: (type, id) => api.me.saved.save(type, id),
          remove: (type, id) => api.me.saved.remove(type, id),
          changes: (since) => api.sync.changes(since),
        },
      }),
    [store, api],
  );

  useEffect(() => {
    // Fora da sessão (incluindo ao arrancar sem sessão): apaga o que houver no dispositivo.
    if (status === 'signedOut') void sync.clear();
    if (!signedIn) return;
    void sync.sync();
    const appState = AppState.addEventListener('change', (s) => {
      if (s === 'active') void sync.sync();
    });
    const network = NetInfo.addEventListener((s) => {
      if (s.isConnected) void sync.sync();
    });
    return () => {
      appState.remove();
      network();
    };
  }, [sync, signedIn, status]);

  return <SavedContext.Provider value={sync}>{children}</SavedContext.Provider>;
}

/** Estado dos guardados para os ecrãs (atualiza quando a cópia local muda). */
export function useSaved() {
  const sync = useContext(SavedContext);
  if (!sync) throw new Error('useSaved fora do SavedProvider');
  const subscribe = (listener: () => void) => sync.subscribe(listener);
  const items = useSyncExternalStore(subscribe, sync.items);
  const status = useSyncExternalStore(subscribe, () => JSON.stringify(sync.status()));
  return {
    items,
    status: JSON.parse(status) as ReturnType<SavedSync['status']>,
    isSaved: sync.isSaved,
    setSaved: sync.setSaved,
    retry: sync.sync,
  };
}
