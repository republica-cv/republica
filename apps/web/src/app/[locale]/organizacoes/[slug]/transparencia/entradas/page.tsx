import { financeCsvUrl } from '@republica/api-client';
import { buttonVariants, cn, EmptyState, ErrorState } from '@republica/ui';
import { FINANCE_KINDS, type FinanceKind } from '@republica/validation';
import { Download } from 'lucide-react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { CursorPagination } from '@/components/content/pagination';
import { PageHeader, PageShell } from '@/components/content/page-header';
import { EntryList } from '@/components/transparency/entries';
import { Link } from '@/i18n/navigation';
import { load, serverApi } from '@/lib/api';
import { config } from '@/lib/config';
import { getPublicFlags, isFlagOn } from '@/lib/flags';
import { pageAlternates, searchParam } from '@/lib/seo';
import { requireSection } from '@/lib/organizations/sections';
import { sectionPath } from '@republica/deep-links';

const PATH = `${sectionPath('transparency')}/entradas`;
const isKind = (v: string | undefined): v is FinanceKind =>
  (FINANCE_KINDS as readonly string[]).includes(v ?? '');

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/organizacoes/[slug]/transparencia/entradas'>): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'transparency' });
  return { title: t('entries'), alternates: pageAlternates(PATH, locale) };
}

/**
 * Todas as entradas de um ano (entrega 3.2b), por tipo, mais recentes primeiro; as
 * anuladas aparecem com o motivo. Só com a flag `transparency`.
 */
export default async function EntriesPage({
  params,
  searchParams,
}: PageProps<'/[locale]/organizacoes/[slug]/transparencia/entradas'>) {
  const { locale, slug: org } = await params;
  await requireSection(locale, org, 'transparency');
  setRequestLocale(locale);
  // Ler o endereço antes da flag: assim a página é sempre dinâmica. Se a flag viesse primeiro
  // e a API falhasse durante a build, o 404 ficava guardado como página estática.
  const query = await searchParams;
  if (!isFlagOn(await getPublicFlags(), 'transparency')) notFound();
  const t = await getTranslations('transparency');
  const tipo = searchParam(query, 'tipo');
  const kind = isKind(tipo) ? tipo : undefined;
  const cursor = searchParam(query, 'cursor');
  const api = serverApi(locale);
  const summary = await load(() =>
    api.finance.summary({
      organization: org,
      year: Number(searchParam(query, 'ano')) || undefined,
    }),
  );
  const year = summary.ok ? summary.data.year : new Date().getUTCFullYear();
  const page = await load(() =>
    api.finance.list({
      organization: org,
      year,
      limit: 20,
      ...(kind && { kind }),
      ...(cursor && { cursor }),
    }),
  );
  const href = (k: FinanceKind | undefined) => `${PATH}?ano=${year}${k ? `&tipo=${k}` : ''}`;

  return (
    <PageShell>
      <PageHeader
        title={t('entries')}
        intro={t('privacy')}
        crumbs={[{ label: t('title'), href: sectionPath('transparency') }, { label: t('entries') }]}
      />
      {summary.ok && summary.data.years.length > 0 && (
        <nav aria-label={t('years')}>
          <ul className="flex flex-wrap gap-2">
            {summary.data.years.map((y) => (
              <li key={y}>
                <Link
                  href={`${PATH}?ano=${y}${kind ? `&tipo=${kind}` : ''}`}
                  aria-current={y === year ? 'page' : undefined}
                  className={cn(
                    'inline-flex min-h-11 items-center rounded-full border px-4 text-body-sm font-semibold',
                    y === year
                      ? 'border-brand bg-brand text-on-brand'
                      : 'border-line text-fg hover:bg-fg/5',
                  )}
                >
                  {y}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
      <nav aria-label={t('filters')}>
        <ul className="flex flex-wrap gap-2">
          {([undefined, ...FINANCE_KINDS] as const).map((k) => (
            <li key={k ?? 'all'}>
              <Link
                href={href(k)}
                aria-current={k === kind ? 'page' : undefined}
                className={cn(
                  'inline-flex min-h-11 items-center rounded-full border px-4 text-body-sm font-semibold',
                  k === kind
                    ? 'border-transparent bg-fg text-canvas'
                    : 'border-line text-fg hover:bg-fg/5',
                )}
              >
                {k ? t(`kinds.${k}`) : t('all')}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      {!page.ok ? (
        <ErrorState message={t('error')} />
      ) : page.data.data.length === 0 ? (
        <EmptyState message={t('emptyKind', { year })} />
      ) : (
        <EntryList
          entries={page.data.data}
          locale={locale}
          label={kind ? t(`kinds.${kind}`) : t('entries')}
        />
      )}
      {page.ok && (
        <CursorPagination
          path={PATH}
          filters={{ ano: String(year), tipo: kind }}
          cursor={cursor}
          nextCursor={page.data.nextCursor}
        />
      )}
      <div>
        <a
          href={financeCsvUrl(config.publicApiUrl, year, org)}
          download
          className={buttonVariants({ variant: 'secondary', size: 'sm' })}
        >
          <Download aria-hidden />
          {t('csv', { year })}
        </a>
      </div>
    </PageShell>
  );
}
