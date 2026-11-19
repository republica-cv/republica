/**
 * Armazenamento da sessão em partes, sobre um cofre do sistema que só aceita valores
 * pequenos (Keychain/Keystore no telemóvel, Gestor de Credenciais do Windows…).
 * A contagem escreve-se no fim: uma escrita interrompida nunca deixa uma sessão
 * corrompida, e apagar remove todas as partes.
 */
export interface SecretBackend {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  delete(key: string): Promise<void>;
}

export interface KeyValueStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

export function createChunkedStorage(backend: SecretBackend, chunkSize: number): KeyValueStorage {
  const countKey = (key: string) => `${key}.n`;
  const partKey = (key: string, i: number) => `${key}.${i}`;
  const indexes = (n: number) => Array.from({ length: n }, (_, i) => i);

  async function partsOf(key: string): Promise<number> {
    const n = Number(await backend.get(countKey(key)));
    return Number.isInteger(n) && n > 0 ? n : 0;
  }

  const storage: KeyValueStorage = {
    async getItem(key) {
      const n = await partsOf(key);
      if (n === 0) return null;
      const parts = await Promise.all(indexes(n).map((i) => backend.get(partKey(key, i))));
      return parts.every((p): p is string => p !== null) ? parts.join('') : null;
    },

    async setItem(key, value) {
      await storage.removeItem(key);
      const parts = indexes(Math.ceil(value.length / chunkSize)).map((i) =>
        value.slice(i * chunkSize, (i + 1) * chunkSize),
      );
      await Promise.all(parts.map((part, i) => backend.set(partKey(key, i), part)));
      await backend.set(countKey(key), String(parts.length));
    },

    async removeItem(key) {
      const n = await partsOf(key);
      await backend.delete(countKey(key));
      await Promise.all(indexes(n).map((i) => backend.delete(partKey(key, i))));
    },
  };
  return storage;
}
