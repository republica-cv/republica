import { defineConfig } from 'tsup';

/**
 * Bundle único para produção (Docker). Os packages do monorepo (@republica/*) são
 * incluídos no bundle; as dependências npm ficam externas e são instaladas na imagem.
 */
export default defineConfig({
  entry: ['src/server.ts'],
  format: ['esm'],
  platform: 'node',
  target: 'node22',
  outDir: 'dist',
  clean: true,
  sourcemap: true,
  noExternal: [/^@republica\//],
});
