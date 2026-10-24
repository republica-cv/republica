import { HTML_LANG, isMachineLocale } from '@republica/localization';
import type { Metadata, Viewport } from 'next';
import { notFound } from 'next/navigation';
import { hasLocale } from 'next-intl';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { BottomNav } from '@/components/layout/bottom-nav';
import { Footer } from '@/components/layout/footer';
import { MachineTranslationBanner } from '@/components/layout/machine-banner';
import { ConnectionStatus, PwaProvider } from '@/components/pwa/pwa';
import { Sidebar } from '@/components/layout/sidebar';
import { Topbar } from '@/components/layout/topbar';
import { htmlLang, UI_LOCALES } from '@/i18n/locales';
import { getPathname } from '@/i18n/navigation';
import { ClientMessages } from '@/i18n/client-messages';
import { routing } from '@/i18n/routing';
import { config, isProduction } from '@/lib/config';
import { cormorant, inter, sora } from '../fonts';
import '../globals.css';

/** Só os idiomas nossos são gerados no build; os automáticos são gerados a pedido (e em cache). */
export function generateStaticParams() {
  return UI_LOCALES.map((locale) => ({ locale }));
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
    // PWA: ícone e título no ecrã principal do iPhone (o manifest cobre os restantes).
    icons: { apple: '/icons/apple-touch-icon.png' },
    appleWebApp: { capable: true, title: t('meta.siteName'), statusBarStyle: 'default' },
    alternates: {
      canonical: getPathname({ href: '/', locale }),
      languages: Object.fromEntries(
        UI_LOCALES.map((l) => [HTML_LANG[l], getPathname({ href: '/', locale: l })]),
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
    // Indexáveis: só produção e só idiomas traduzidos por nós (nunca tradução automática).
    robots:
      isProduction && !isMachineLocale(locale)
        ? { index: true, follow: true }
        : { index: false, follow: false },
  };
}

export default async function LocaleLayout({ children, params }: LayoutProps<'/[locale]'>) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const t = await getTranslations();

  return (
    <html
      lang={htmlLang(locale)}
      className={`${sora.variable} ${inter.variable} ${cormorant.variable}`}
    >
      <body className="min-h-dvh antialiased">
        <a
          href="#conteudo"
          className="sr-only rounded-md bg-brand px-4 py-3 font-semibold text-on-brand focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50"
        >
          {t('a11y.skipToContent')}
        </a>
        <ClientMessages>
          <PwaProvider>
            <Sidebar />
            <div className="flex min-h-dvh flex-col desktop:pl-64">
              {!isProduction && (
                <p className="bg-caution/10 px-4 py-2 text-center text-caption text-caution">
                  {t('demo.banner')}
                </p>
              )}
              {isMachineLocale(locale) && <MachineTranslationBanner locale={locale} />}
              <ConnectionStatus />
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
          </PwaProvider>
        </ClientMessages>
      </body>
    </html>
  );
}
