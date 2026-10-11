// Configuração ESLint para packages e apps React (DOM).
import jsxA11y from 'eslint-plugin-jsx-a11y';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import base from './eslint.config.js';

export default [
  ...base,
  jsxA11y.flatConfigs.recommended,
  reactHooks.configs.flat['recommended-latest'] ?? reactHooks.configs['recommended-latest'],
  {
    languageOptions: {
      globals: { ...globals.browser },
    },
  },
];
