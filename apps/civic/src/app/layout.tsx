import { HTML_LANG, isUiLocale } from '@republica/localization';
import type { Metadata, Viewport } from 'next';
import { NextIntlClientProvider } from 'next-intl';
import { getLocale, getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';
import { Footer, Header } from '@/components/shell';
import { getMe } from '@/lib/auth/server';
import { isProduction } from '@/lib/config';
import { cormorant, inter, sora } from './fonts';
import './globals.css';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('civic.meta');
  return {
    title: { default: t('title'), template: t('template', { title: '%s' }) },
    description: t('description'),
    // Fora dos motores de busca (também pelo header X-Robots-Tag): o site é que é indexado.
    robots: { index: false, follow: false },
  };
}

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#FFFFFB' },
    { media: '(prefers-color-scheme: dark)', color: '#0B1B33' },
  ],
};

/**
 * Espaço cívico (entrega 2.12, civica.republica.cv): consultas e, mais tarde, assembleias
 * e a votação vinculativa (ADR-012). Todas as páginas são dinâmicas (sessão e nonce da
 * CSP em cada pedido).
 */
export default async function RootLayout({ children }: { children: ReactNode }) {
  const t = await getTranslations();
  const locale = await getLocale();
  const me = await getMe();
  return (
    <html
      lang={isUiLocale(locale) ? HTML_LANG[locale] : 'pt-PT'}
      className={`${sora.variable} ${inter.variable} ${cormorant.variable}`}
    >
      <body className="flex min-h-dvh flex-col antialiased">
        <a
          href="#conteudo"
          className="sr-only rounded-md bg-brand px-4 py-3 font-semibold text-on-brand focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50"
        >
          {t('a11y.skipToContent')}
        </a>
        <NextIntlClientProvider>
          {!isProduction && (
            <p className="bg-caution/10 px-4 py-2 text-center text-caption text-caution">
              {t('demo.banner')}
            </p>
          )}
          <Header me={me} />
          {children}
          <Footer />
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
