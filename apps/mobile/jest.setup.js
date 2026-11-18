/* global jest */
// Testes: API fictícia (nunca a real) e rede simulada.
process.env.EXPO_PUBLIC_API_URL = 'https://api.teste.invalid';

jest.mock('@react-native-community/netinfo', () =>
  require('@react-native-community/netinfo/jest/netinfo-mock.js'),
);

// A configuração do Expo (hostUri) só existe com o servidor de desenvolvimento.
jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: null } }));

// Os testes indicam o idioma explicitamente. (Sem este mock, o jest-expo procura os mocks
// nativos pelo caminho na pilha de chamadas, que falha em pastas com parênteses.)
jest.mock('expo-localization', () => ({ getLocales: () => [{ languageTag: 'pt-PT' }] }));
