/* global jest */
// Testes: API fictícia (nunca a real) e rede simulada.
process.env.EXPO_PUBLIC_API_URL = 'https://api.teste.invalid';
process.env.EXPO_PUBLIC_WEB_URL = 'https://teste.invalid';

jest.mock('@react-native-community/netinfo', () =>
  require('@react-native-community/netinfo/jest/netinfo-mock.js'),
);

// A configuração do Expo (hostUri) só existe com o servidor de desenvolvimento.
jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: null } }));

// Os testes indicam o idioma explicitamente. (Sem este mock, o jest-expo procura os mocks
// nativos pelo caminho na pilha de chamadas, que falha em pastas com parênteses.)
jest.mock('expo-localization', () => ({ getLocales: () => [{ languageTag: 'pt-PT' }] }));

// SQLite (kv-store dos guardados) simulado em memória.
jest.mock('expo-sqlite/kv-store', () => {
  const data = new Map();
  return {
    __esModule: true,
    default: {
      getItem: async (key) => data.get(key) ?? null,
      setItem: async (key, value) => void data.set(key, value),
      removeItem: async (key) => void data.delete(key),
    },
  };
});

// Keychain/Keystore simulado em memória (o limite de tamanho por valor é verificado).
jest.mock('expo-secure-store', () => {
  const store = new Map();
  return {
    WHEN_UNLOCKED_THIS_DEVICE_ONLY: 'WHEN_UNLOCKED_THIS_DEVICE_ONLY',
    __store: store,
    getItemAsync: async (key) => store.get(key) ?? null,
    setItemAsync: async (key, value) => {
      if (value.length > 2048) throw new Error('valor demasiado grande para o SecureStore');
      store.set(key, value);
    },
    deleteItemAsync: async (key) => {
      store.delete(key);
    },
  };
});
