import * as SecureStore from 'expo-secure-store';

/**
 * Armazenamento da sessão no Keychain (iOS) / Keystore (Android), nunca em texto simples.
 * O SecureStore aceita valores pequenos, por isso a sessão é guardada em partes; a
 * contagem escreve-se no fim, para uma escrita interrompida nunca deixar uma sessão
 * corrompida. Só neste dispositivo e com o telemóvel desbloqueado (fora das cópias).
 */
const CHUNK = 1800;
const OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};

const countKey = (key: string) => `${key}.n`;
const partKey = (key: string, i: number) => `${key}.${i}`;
const indexes = (n: number) => Array.from({ length: n }, (_, i) => i);

async function partsOf(key: string): Promise<number> {
  const n = Number(await SecureStore.getItemAsync(countKey(key), OPTIONS));
  return Number.isInteger(n) && n > 0 ? n : 0;
}

export const secureStorage = {
  async getItem(key: string): Promise<string | null> {
    const n = await partsOf(key);
    if (n === 0) return null;
    const parts = await Promise.all(
      indexes(n).map((i) => SecureStore.getItemAsync(partKey(key, i), OPTIONS)),
    );
    return parts.every((p): p is string => p !== null) ? parts.join('') : null;
  },

  async setItem(key: string, value: string): Promise<void> {
    await secureStorage.removeItem(key);
    const parts = indexes(Math.ceil(value.length / CHUNK)).map((i) =>
      value.slice(i * CHUNK, (i + 1) * CHUNK),
    );
    await Promise.all(
      parts.map((part, i) => SecureStore.setItemAsync(partKey(key, i), part, OPTIONS)),
    );
    await SecureStore.setItemAsync(countKey(key), String(parts.length), OPTIONS);
  },

  async removeItem(key: string): Promise<void> {
    const n = await partsOf(key);
    await SecureStore.deleteItemAsync(countKey(key), OPTIONS);
    await Promise.all(indexes(n).map((i) => SecureStore.deleteItemAsync(partKey(key, i), OPTIONS)));
  },
};
