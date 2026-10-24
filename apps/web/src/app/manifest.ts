import { DEFAULT_LOCALE, getMessages } from '@republica/localization';
import type { MetadataRoute } from 'next';

/**
 * Web App Manifest (docs/pwa.md): instalável, com ícones gerados a partir do
 * símbolo oficial (scripts/brand/pwa-icons.mjs) e cores dos tokens. Textos em
 * português (o idioma principal), vindos de @republica/localization.
 */
export default function manifest(): MetadataRoute.Manifest {
  const m = getMessages(DEFAULT_LOCALE);
  return {
    id: '/',
    name: m.meta.siteName,
    short_name: m.meta.siteName,
    description: m.meta.description,
    lang: DEFAULT_LOCALE,
    dir: 'ltr',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'any',
    // Branco quente da marca (fundo do ícone e do ecrã de arranque).
    background_color: '#FFFFFB',
    theme_color: '#0B1B33',
    categories: ['news', 'politics', 'social'],
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    shortcuts: [
      {
        name: m.nav.proposals,
        url: '/propostas',
        icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }],
      },
      {
        name: m.nav.media,
        url: '/media',
        icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }],
      },
      {
        name: m.nav.documents,
        url: '/documentos',
        icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }],
      },
    ],
  };
}
