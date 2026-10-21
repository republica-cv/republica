import config from '@republica/config/eslint/react';

export default [
  ...config,
  { ignores: ['.next/**', 'next-env.d.ts', 'playwright-report/**', 'test-results/**'] },
];
