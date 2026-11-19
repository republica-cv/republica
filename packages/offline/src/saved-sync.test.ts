import { ApiClientError } from '@republica/api-client';
import type { SavedItem, SavedTargetType, SyncChanges } from '@republica/validation';
import { describe, expect, it, vi } from 'vitest';
import { backoffMs, createSavedSync, type KeyValueStore, type SyncApi } from './saved-sync';

const ID_A = '00000000-0000-4000-8000-00000000000a';
const ID_B = '00000000-0000-4000-8000-00000000000b';
const item = (targetId: string, savedAt = '2026-11-01T10:00:00.000Z'): SavedItem => ({
  targetType: 'proposal',
  targetId,
  title: `Proposta ${targetId.slice(-1)}`,
  slug: `proposta-${targetId.slice(-1)}`,
  savedAt,
});

function memoryStore(): KeyValueStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: async (k) => data.get(k) ?? null,
    setItem: async (k, v) => void data.set(k, v),
    removeItem: async (k) => void data.delete(k),
  };
}

/** Servidor simulado: um conjunto de guardados e um registo de alterações. */
function fakeServer() {
  const saved = new Map<string, SavedItem>();
  let offline = false;
  let t = 0;
  const changes: SyncChanges = {
    cursor: '',
    preferences: null,
    saved: { upserts: [], deletes: [] },
  };
  const api: SyncApi & { calls: string[] } = {
    calls: [],
    save: vi.fn(async (type: SavedTargetType, id: string) => {
      api.calls.push(`save ${id}`);
      if (offline) throw new ApiClientError('NETWORK_ERROR', 0);
      if (id === ID_B) throw new ApiClientError('NOT_FOUND', 404);
      const it = { ...item(id), targetType: type };
      saved.set(id, it);
      return it;
    }),
    remove: vi.fn(async (_type: SavedTargetType, id: string) => {
      api.calls.push(`remove ${id}`);
      if (offline) throw new ApiClientError('NETWORK_ERROR', 0);
      saved.delete(id);
      return null;
    }),
    changes: vi.fn(async () => {
      if (offline) throw new ApiClientError('NETWORK_ERROR', 0);
      t += 1;
      return {
        ...changes,
        cursor: `2026-11-19T00:00:0${t}.000Z`,
        saved: { upserts: [...saved.values()], deletes: [] },
      };
    }),
  };
  return {
    api,
    saved,
    setOffline: (v: boolean) => (offline = v),
  };
}

describe('backoffMs', () => {
  it('cresce exponencialmente, com variação, e nunca passa de 1 hora', () => {
    expect(backoffMs(1, () => 1)).toBe(2000);
    expect(backoffMs(1, () => 0)).toBe(1000);
    expect(backoffMs(3, () => 1)).toBe(8000);
    expect(backoffMs(40, () => 1)).toBe(60 * 60 * 1000);
  });
});

describe('createSavedSync', () => {
  it('guardar mostra logo, envia, e o pull confirma (estado do servidor)', async () => {
    const server = fakeServer();
    const sync = createSavedSync({ store: memoryStore(), api: server.api });
    await sync.setSaved(item(ID_A), true);
    expect(sync.isSaved({ targetType: 'proposal', targetId: ID_A })).toBe(true);
    await sync.sync();
    expect(server.saved.has(ID_A)).toBe(true);
    expect(sync.status()).toEqual({ state: 'idle', pending: 0 });
  });

  it('sem rede: fica na fila (persistida), espera e envia quando a rede volta', async () => {
    const server = fakeServer();
    const store = memoryStore();
    let clock = 1_000;
    const sync = createSavedSync({ store, api: server.api, now: () => clock, random: () => 1 });
    server.setOffline(true);
    await sync.setSaved(item(ID_A), true);
    await sync.sync();
    expect(sync.status()).toEqual({ state: 'offline', pending: 1 });
    expect(sync.isSaved({ targetType: 'proposal', targetId: ID_A })).toBe(true);

    // A fila sobrevive a reiniciar a app.
    const reopened = createSavedSync({ store, api: server.api, now: () => clock, random: () => 1 });
    await reopened.ready;
    expect(reopened.status().pending).toBe(1);

    // Antes de passar a espera, não tenta de novo.
    server.setOffline(false);
    const before = server.api.calls.length;
    await reopened.sync();
    expect(server.api.calls.length).toBe(before);
    clock += 2_000;
    await reopened.sync();
    expect(server.saved.has(ID_A)).toBe(true);
    expect(reopened.status()).toEqual({ state: 'idle', pending: 0 });
  });

  it('guardar e retirar seguidos: só a última ação é enviada', async () => {
    const server = fakeServer();
    server.setOffline(true);
    const sync = createSavedSync({ store: memoryStore(), api: server.api });
    await sync.ready;
    // Ainda sem tentativas: as ações sobre o mesmo item juntam-se.
    const pause = server.api.save as ReturnType<typeof vi.fn>;
    pause.mockClear();
    await Promise.all([sync.setSaved(item(ID_A), true), sync.setSaved(item(ID_A), false)]);
    expect(sync.isSaved({ targetType: 'proposal', targetId: ID_A })).toBe(false);
    expect(sync.status().pending).toBeLessThanOrEqual(1);
  });

  it('recusa definitiva (ex.: deixou de ser público): desfaz no ecrã e não repete', async () => {
    const server = fakeServer();
    const sync = createSavedSync({ store: memoryStore(), api: server.api });
    await sync.setSaved(item(ID_B), true);
    await sync.sync();
    expect(sync.isSaved({ targetType: 'proposal', targetId: ID_B })).toBe(false);
    expect(sync.status().pending).toBe(0);
  });

  it('o pull traz o que foi guardado noutro dispositivo e retira o que lá foi retirado', async () => {
    const server = fakeServer();
    const sync = createSavedSync({ store: memoryStore(), api: server.api });
    server.saved.set(ID_A, item(ID_A));
    await sync.sync();
    expect(sync.items().map((i) => i.targetId)).toEqual([ID_A]);

    // Retirado noutro dispositivo: o servidor manda um "delete".
    server.saved.delete(ID_A);
    (server.api.changes as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      cursor: '2026-11-19T00:01:00.000Z',
      preferences: { locale: 'pt-PT', theme: 'dark', reducedMotion: false, fontScale: 1 },
      saved: { upserts: [], deletes: [{ targetType: 'proposal', targetId: ID_A }] },
    });
    await sync.sync();
    expect(sync.items()).toEqual([]);
    expect(sync.preferences()?.theme).toBe('dark');
  });

  it('terminar sessão apaga tudo deste dispositivo', async () => {
    const server = fakeServer();
    const store = memoryStore();
    const sync = createSavedSync({ store, api: server.api });
    await sync.setSaved(item(ID_A), true);
    await sync.sync();
    await sync.clear();
    expect(sync.items()).toEqual([]);
    expect(sync.status().pending).toBe(0);
    expect(store.data.size).toBe(0);
  });
});
