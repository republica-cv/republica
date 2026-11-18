import config from '@republica/config/eslint/native';

export default [
  ...config,
  {
    // metro.config.js e jest.setup.js seguem o formato CommonJS das ferramentas.
    ignores: [
      '.expo/**',
      'android/**',
      'ios/**',
      'expo-env.d.ts',
      'metro.config.js',
      'jest.setup.js',
    ],
  },
];
