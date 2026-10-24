import localFont from 'next/font/local';

/**
 * Fontes da identidade (ADR-011) a partir dos pacotes @fontsource (licença SIL OFL),
 * servidas pelo próprio site: o build não depende da rede (Google Fonts) e o navegador
 * de quem visita nunca contacta terceiros.
 */
export const sora = localFont({
  src: '../../node_modules/@fontsource-variable/sora/files/sora-latin-wght-normal.woff2',
  weight: '100 800',
  variable: '--font-sora',
  display: 'swap',
  // Títulos de secção, abaixo do primeiro ecrã: não compete com o título do hero (LCP).
  preload: false,
});

export const inter = localFont({
  src: '../../node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2',
  weight: '100 900',
  variable: '--font-inter',
  display: 'swap',
});

export const cormorant = localFont({
  src: [
    {
      path: '../../node_modules/@fontsource/cormorant-garamond/files/cormorant-garamond-latin-500-normal.woff2',
      weight: '500',
    },
    {
      path: '../../node_modules/@fontsource/cormorant-garamond/files/cormorant-garamond-latin-600-normal.woff2',
      weight: '600',
    },
  ],
  variable: '--font-cormorant',
  display: 'swap',
});
