import type { Metadata, Viewport } from 'next';
import { Cormorant_Garamond, Inter, Sora } from 'next/font/google';
import { NextIntlClientProvider } from 'next-intl';
import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';
import { isProduction } from '@/lib/config';
import './globals.css';

const sora = Sora({ subsets: ['latin'], variable: '--font-sora', display: 'swap' });
const inter = Inter({ subsets: ['latin'], variable: '--font-inter', display: 'swap' });
const cormorant = Cormorant_Garamond({
  subsets: ['latin'],
  weight: ['500', '600'],
  variable: '--font-cormorant',
  display: 'swap',
});

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.meta');
  return {
    title: { default: t('title'), template: t('template', { title: '%s' }) },
    // Painel privado: nunca indexado (também pelo header X-Robots-Tag).
    robots: { index: false, follow: false },
  };
}

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#FFFFFB' },
    { media: '(prefers-color-scheme: dark)', color: '#0B1B33' },
  ],
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const t = await getTranslations();
  return (
    <html lang="pt-PT" className={`${sora.variable} ${inter.variable} ${cormorant.variable}`}>
      <body className="min-h-dvh antialiased">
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
          {children}
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
