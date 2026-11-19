import { createChunkedStorage } from '@republica/auth/chunked-storage';
import * as SecureStore from 'expo-secure-store';

/**
 * Sessão no Keychain (iOS) / Keystore (Android), nunca em texto simples, só neste
 * dispositivo e com o telemóvel desbloqueado (fora das cópias). O SecureStore aceita
 * valores pequenos: a sessão vai em partes (@republica/auth/chunked-storage).
 */
const OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};

export const secureStorage = createChunkedStorage(
  {
    get: (key) => SecureStore.getItemAsync(key, OPTIONS),
    set: (key, value) => SecureStore.setItemAsync(key, value, OPTIONS),
    delete: (key) => SecureStore.deleteItemAsync(key, OPTIONS),
  },
  1800,
);
