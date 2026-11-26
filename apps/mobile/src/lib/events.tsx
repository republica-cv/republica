import type { KeyValueStore } from '@republica/offline';
import { eventSchema, type AgendaEvent } from '@republica/validation';
import { useQuery } from '@tanstack/react-query';
import kvStore from 'expo-sqlite/kv-store';
import { useEffect } from 'react';
import { isNetworkError, useApi } from './api';
import { useSession } from './session';

/**
 * Os meus eventos (entrega 2.9c), também sem rede: cada vez que a lista chega da API fica
 * uma cópia no dispositivo (SQLite); sem ligação, mostra-se essa cópia com a data. Sem
 * sessão, a cópia apaga-se (dados pessoais).
 */
const KEY = 'republica.myEvents.v1';
const eventsSchema = eventSchema.array();

/** A cópia local, validada com o mesmo contrato (uma versão antiga ou estragada ignora-se). */
function readCache(raw: string | null): MyEvents | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as { savedAt?: unknown; data?: unknown };
    const data = eventsSchema.safeParse(value.data);
    return typeof value.savedAt === 'string' && data.success
      ? { data: data.data, offlineSince: value.savedAt }
      : null;
  } catch {
    return null;
  }
}

/** Chave das consultas da agenda: tudo o que é pessoal fica em "me" (sai com a sessão). */
export const AGENDA_KEY = ['agenda'] as const;
export const MY_EVENTS_KEY = ['me', 'events', 'upcoming'] as const;

export interface MyEvents {
  data: AgendaEvent[];
  /** Hora da cópia local, quando a lista veio do dispositivo (sem rede); senão, null. */
  offlineSince: string | null;
}

export function useMyEvents(store: KeyValueStore = kvStore as KeyValueStore) {
  const api = useApi();
  const { status } = useSession();
  return useQuery({
    queryKey: MY_EVENTS_KEY,
    enabled: status === 'signedIn',
    queryFn: async (): Promise<MyEvents> => {
      try {
        const page = await api.me.events.list({ when: 'upcoming', limit: 50 });
        await store.setItem(
          KEY,
          JSON.stringify({ savedAt: new Date().toISOString(), data: page.data }),
        );
        return { data: page.data, offlineSince: null };
      } catch (e) {
        if (isNetworkError(e)) {
          const cached = readCache(await store.getItem(KEY));
          if (cached) return cached;
        }
        throw e;
      }
    },
  });
}

/** Apaga a cópia local dos meus eventos quando não há sessão (montado na raiz da app). */
export function MyEventsCleaner({ store = kvStore as KeyValueStore }: { store?: KeyValueStore }) {
  const { status } = useSession();
  useEffect(() => {
    if (status === 'signedOut') void store.removeItem(KEY);
  }, [status, store]);
  return null;
}
