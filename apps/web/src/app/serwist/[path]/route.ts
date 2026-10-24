import { spawnSync } from 'node:child_process';
import { createSerwistRoute } from '@serwist/turbopack';

/**
 * Serve o service worker (/serwist/sw.js), gerado a partir de src/sw/sw.ts com a
 * lista de ficheiros a pré-guardar. A revisão (commit) renova as páginas offline.
 */
const revision =
  spawnSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf-8' }).stdout?.trim() ||
  crypto.randomUUID();

export const { dynamic, dynamicParams, revalidate, generateStaticParams, GET } = createSerwistRoute(
  {
    swSrc: 'src/sw/sw.ts',
    useNativeEsbuild: true,
    // Páginas "sem ligação", sempre disponíveis.
    additionalPrecacheEntries: [
      { url: '/offline', revision },
      { url: '/en/offline', revision },
    ],
  },
);
