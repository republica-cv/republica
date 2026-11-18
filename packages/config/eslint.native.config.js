// Configuração ESLint para React Native (apps/mobile). Sem jsx-a11y, que valida DOM:
// a acessibilidade nativa (accessibilityRole, accessibilityLabel) verifica-se nos testes.
import reactHooks from 'eslint-plugin-react-hooks';
import base from './eslint.config.js';

export default [
  ...base,
  reactHooks.configs.flat['recommended-latest'] ?? reactHooks.configs['recommended-latest'],
];
