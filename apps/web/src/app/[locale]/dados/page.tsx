import { cn, EmptyState, ErrorState } from '@republica/ui';
import {
  INDICATOR_THEMES,
  type IndicatorSummary,
  type IndicatorTheme,
} from '@republica/validation';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { PageHeader, PageShell } from '@/components/content/page-header';
import { IndicatorCard } from '@/components/observatory/indicator-card';
import { Link } from '@/i18n/navigation';
import { load, serverApi } from '@/lib/api';
import { getPublicFlags, isFlagOn } from '@/lib/flags';
import { isTheme, OBSERVATORY_PATH } from '@/lib/observatory/present';
import { pageAlternates, searchParam } from '@/lib/seo';

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/dados'>): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'observatory' });
  return {
    title: t('title'),
    description: t('intro'),
    alternates: pageAlternates(OBSERVATORY_PATH, locale),
  };
}

/**
 * Observatório (entrega 3.1b): indicadores por tema, cada um com o valor mais recente, a
 * variação e a fonte. Público e em cache (não lê a sessão). Só com a flag `observatory`.
 */
export default async function ObservatoryPage({
  params,
  searchParams,
}: PageProps<'/[locale]/dados'>) {
  const { locale } = await params;
  setRequestLocale(locale);
  // Ler o endereço antes da flag: assim a página é sempre dinâmica. Se a flag viesse primeiro
  // e a API falhasse durante a build, o 404 ficava guardado como página estática.
  const query = await searchParams;
  if (!isFlagOn(await getPublicFlags(), 'observatory')) notFound();
  const t = await getTranslations('observatory');
  const requested = searchParam(query, 'tema');
  const theme = isTheme(requested) ? requested : null;
  const list = await load(() => serverApi(locale).indicators.list());

  const byTheme = new Map<IndicatorTheme, IndicatorSummary[]>();
  if (list.ok) {
    for (const i of list.data.data) byTheme.set(i.theme, [...(byTheme.get(i.theme) ?? []), i]);
  }
  // Só os temas com indicadores, pela ordem da especificação.
  const themes = INDICATOR_THEMES.filter((th) => byTheme.has(th));
  const shown = theme ? [theme] : themes;
  const chips = [
    { key: 'all', label: t('themes.all'), href: OBSERVATORY_PATH, active: !theme },
    ...themes.map((th) => ({
      key: th,
      label: t(`themes.${th}`),
      href: `${OBSERVATORY_PATH}?tema=${th}`,
      active: theme === th,
    })),
  ];

  return (
    <PageShell>
      <PageHeader title={t('title')} intro={t('intro')} crumbs={[{ label: t('title') }]} />

      {!list.ok ? (
        <ErrorState message={t('error')} />
      ) : themes.length === 0 ? (
        <EmptyState message={t('empty')} />
      ) : (
        <>
          <nav aria-label={t('themes.label')}>
            <ul className="flex flex-wrap gap-2">
              {chips.map((chip) => (
                <li key={chip.key}>
                  <Link
                    href={chip.href}
                    aria-current={chip.active ? 'page' : undefined}
                    className={cn(
                      'inline-flex min-h-11 items-center rounded-full border px-4 text-body-sm font-semibold',
                      chip.active
                        ? 'border-brand bg-brand text-on-brand'
                        : 'border-line text-fg hover:bg-fg/5',
                    )}
                  >
                    {chip.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          {shown.map((th) => (
            <section key={th} aria-labelledby={`tema-${th}`} className="flex flex-col gap-4">
              <h2 id={`tema-${th}`} className="font-heading text-h4 text-fg">
                {t(`themes.${th}`)}
              </h2>
              {(byTheme.get(th) ?? []).length === 0 ? (
                <EmptyState message={t('empty')} />
              ) : (
                <ul className="grid gap-4 tablet:grid-cols-2 desktop:grid-cols-3">
                  {(byTheme.get(th) ?? []).map((i) => (
                    <li key={i.id}>
                      <IndicatorCard i={i} locale={locale} />
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ))}
        </>
      )}
    </PageShell>
  );
}
