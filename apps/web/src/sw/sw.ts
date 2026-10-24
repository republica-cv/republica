/// <reference lib="esnext" />
/// <reference lib="webworker" />
import type { PrecacheEntry, RuntimeCaching, SerwistGlobalConfig, SerwistPlugin } from 'serwist';
import {
  CacheFirst,
  ExpirationPlugin,
  NetworkFirst,
  NetworkOnly,
  Serwist,
  StaleWhileRevalidate,
} from 'serwist';

/**
 * Service worker da PWA (docs/pwa.md). Regras de privacidade em primeiro lugar:
 * páginas de conta e de autenticação NUNCA ficam guardadas no dispositivo (pelo
 * caminho e pelo cabeçalho X-Republica-Personal que o servidor lhes junta).
 */

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
}
declare const self: ServiceWorkerGlobalScope;

/** Caminhos privados (com ou sem prefixo de idioma, ex.: /en/perfil). */
const PRIVATE =
  /^\/(?:[a-z]{2}(?:-[A-Z]{2})?\/)?(?:entrar|perfil|conta|recuperar-password)(?:\/|$)|^\/auth\//;

/**
 * Só se guardam respostas 200 sem dados pessoais. As páginas pessoais vêm marcadas
 * pelo servidor (X-Republica-Personal, next.config.ts) — segunda barreira, além do
 * caminho. (O "private, no-store" do Next marca TODAS as páginas dinâmicas, incluindo
 * as públicas, por isso não serve para distinguir.)
 */
const respectCacheControl: SerwistPlugin = {
  cacheWillUpdate: async ({ response }) => {
    if (!response || response.status !== 200 || response.type === 'opaque') return null;
    return response.headers.get('x-republica-personal') ? null : response;
  },
};

const sameOrigin = (url: URL) => url.origin === self.location.origin;
const days = (n: number) => n * 24 * 60 * 60;

const runtimeCaching: RuntimeCaching[] = [
  // 1. Privado: sempre da rede (sem cópia local).
  {
    matcher: ({ url }) => sameOrigin(url) && PRIVATE.test(url.pathname),
    handler: new NetworkOnly(),
  },
  // 2. Ficheiros do build com hash: imutáveis.
  {
    matcher: ({ url }) => sameOrigin(url) && url.pathname.startsWith('/_next/static/'),
    handler: new CacheFirst({
      cacheName: 'next-static',
      plugins: [new ExpirationPlugin({ maxEntries: 200, maxAgeSeconds: days(365) })],
    }),
  },
  // 3. Imagens e ícones do site.
  {
    matcher: ({ request, url }) => sameOrigin(url) && request.destination === 'image',
    handler: new StaleWhileRevalidate({
      cacheName: 'images',
      plugins: [
        new ExpirationPlugin({ maxEntries: 60, maxAgeSeconds: days(30) }),
        respectCacheControl,
      ],
    }),
  },
  // 4. Dados de navegação do Next (RSC) das páginas públicas.
  {
    matcher: ({ request, url }) =>
      sameOrigin(url) && request.headers.get('RSC') === '1' && !PRIVATE.test(url.pathname),
    handler: new NetworkFirst({
      cacheName: 'pages-rsc',
      networkTimeoutSeconds: 4,
      plugins: [
        new ExpirationPlugin({ maxEntries: 60, maxAgeSeconds: days(14) }),
        respectCacheControl,
      ],
    }),
  },
  // 5. Páginas públicas visitadas: rede primeiro; sem rede, a última cópia guardada.
  {
    matcher: ({ request, url }) => sameOrigin(url) && request.mode === 'navigate',
    handler: new NetworkFirst({
      cacheName: 'pages',
      networkTimeoutSeconds: 4,
      plugins: [
        new ExpirationPlugin({ maxEntries: 50, maxAgeSeconds: days(14) }),
        respectCacheControl,
      ],
    }),
  },
];

const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST ?? [],
  // Atualização controlada: a versão nova espera até a pessoa escolher "Atualizar".
  skipWaiting: false,
  clientsClaim: true,
  navigationPreload: true,
  runtimeCaching,
  fallbacks: {
    entries: [
      {
        url: '/en/offline',
        matcher: ({ request }) =>
          // "/en" ou "/en/…" (nunca "/entrar").
          request.destination === 'document' && /^\/en(?:\/|$)/.test(new URL(request.url).pathname),
      },
      { url: '/offline', matcher: ({ request }) => request.destination === 'document' },
    ],
  },
});

// "Atualizar" no aviso de nova versão.
self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') void self.skipWaiting();
});

serwist.addEventListeners();
