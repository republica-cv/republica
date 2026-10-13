import { HTML_LANG, type UiLocale } from '@republica/localization';
import type { Metadata, Viewport } from 'next';
import { Cormorant_Garamond, Inter, Sora } from 'next/font/google';
import { notFound } from 'next/navigation';
import { hasLocale, NextIntlClientProvider } from 'next-intl';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { BottomNav } from '@/components/layout/bottom-nav';
import { Footer } from '@/components/layout/footer';
import { Sidebar } from '@/components/layout/sidebar';
import { Topbar } from '@/components/layout/topbar';
import { getPathname } from '@/i18n/navigation';
import { routing } from '@/i18n/routing';
import { config, isProduction } from '@/lib/config';
import '../globals.css';

const sora = Sora({ subsets: ['latin'], variable: '--font-sora', display: 'swap' });
const inter = Inter({ subsets: ['latin'], variable: '--font-inter', display: 'swap' });
const cormorant = Cormorant_Garamond({
  subsets: ['latin'],
  weight: ['500', '600'],
  variable: '--font-cormorant',
  display: 'swap',
});

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#FFFFFB' },
    { media: '(prefers-color-scheme: dark)', color: '#0B1B33' },
  ],
};

export async function generateMetadata({ params }: LayoutProps<'/[locale]'>): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale });
  return {
    metadataBase: new URL(config.siteUrl),
    title: { default: t('meta.defaultTitle'), template: t('meta.titleTemplate', { title: '%s' }) },
    description: t('meta.description'),
    applicationName: t('meta.siteName'),
    alternates: {
      canonical: getPathname({ href: '/', locale }),
      languages: Object.fromEntries(
        routing.locales.map((l) => [HTML_LANG[l], getPathname({ href: '/', locale: l })]),
      ),
    },
    openGraph: {
      type: 'website',
      siteName: t('meta.siteName'),
      title: t('meta.defaultTitle'),
      description: t('meta.description'),
      locale: locale.replace('-', '_'),
    },
    twitter: {
      card: 'summary_large_image',
      title: t('meta.defaultTitle'),
      description: t('meta.description'),
    },
    // Ambientes que não são produção nunca são indexados.
    robots: isProduction ? { index: true, follow: true } : { index: false, follow: false },
  };
}

export default async function LocaleLayout({ children, params }: LayoutProps<'/[locale]'>) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const t = await getTranslations();

  return (
    <html
      lang={HTML_LANG[locale as UiLocale]}
      className={`${sora.variable} ${inter.variable} ${cormorant.variable}`}
    >
      <body className="min-h-dvh antialiased">
        <a
          href="#conteudo"
          className="sr-only rounded-md bg-brand px-4 py-3 font-semibold text-on-brand focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50"
        >
          {t('a11y.skipToContent')}
        </a>
        <NextIntlClientProvider>
          <Sidebar />
          <div className="flex min-h-dvh flex-col desktop:pl-64">
            {!isProduction && (
              <p className="bg-caution/10 px-4 py-2 text-center text-caption text-caution">
                {t('demo.banner')}
              </p>
            )}
            <Topbar />
            <main
              id="conteudo"
              tabIndex={-1}
              className="flex-1 pb-bottom-nav focus:outline-none desktop:pb-0"
            >
              {children}
            </main>
            <Footer />
          </div>
          <BottomNav />
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
