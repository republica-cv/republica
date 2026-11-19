import { createChunkedStorage, type SecretBackend } from '@republica/auth/chunked-storage';
import { invoke, isTauri } from '@tauri-apps/api/core';

/**
 * Sessão no cofre do sistema (Gestor de Credenciais do Windows, Keychain, Secret
 * Service), através dos comandos Rust de src-tauri/src/secure_store.rs. O cofre aceita
 * valores pequenos: a sessão vai em partes (@republica/auth/chunked-storage).
 */
const vault: SecretBackend = {
  get: (key) => invoke<string | null>('secure_get', { key }),
  set: (key, value) => invoke('secure_set', { key, value }),
  delete: (key) => invoke('secure_delete', { key }),
};

/**
 * Fora do Tauri (só `vite dev` no navegador, para desenvolver a interface): memória do
 * separador, nunca o localStorage. A sessão perde-se ao fechar o separador.
 */
const tabMemory: SecretBackend = {
  get: async (key) => sessionStorage.getItem(key),
  set: async (key, value) => sessionStorage.setItem(key, value),
  delete: async (key) => sessionStorage.removeItem(key),
};

/** Valores de até 1000 caracteres (o Gestor de Credenciais aceita até 2560 bytes). */
export const secureStorage = createChunkedStorage(isTauri() ? vault : tabMemory, 1000);
