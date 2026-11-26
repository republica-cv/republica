import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    testTimeout: 30_000,
    // A preparação dos testes de integração liga-se à BD remota (o 1.º pedido pode demorar).
    hookTimeout: 30_000,
    fileParallelism: false,
  },
});
