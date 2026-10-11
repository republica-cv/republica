import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Testes de integração falam com a BD remota: mais tempo e sem paralelismo entre ficheiros.
    testTimeout: 30_000,
    fileParallelism: false,
  },
});
