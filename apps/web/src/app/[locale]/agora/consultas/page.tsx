import { cn, EmptyState, ErrorState } from '@republica/ui';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { CursorPagination } from '@/components/content/pagination';
import { PageHeader, PageShell } from '@/components/content/page-header';
import { ConsultationSummary } from '@/components/consultations/consultation';
import { Link } from '@/i18n/navigation';
import { load } from '@/lib/api';
import { authedApi } from '@/lib/auth/server';
import { config } from '@/lib/config';
import { getFlags, isFlagOn } from '@/lib/flags';
import { pageAlternates, searchParam } from '@/lib/seo';

const PATH = '/agora/consultas';

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/agora/consultas'>): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'consultations' });
  return { title: t('title'), description: t('intro'), alternates: pageAlternates(PATH, locale) };
}

/**
 * Consultas (entrega 2.7b): abertas ou fechadas, mais recentes primeiro; o questionário
 * abre na página de cada consulta. Com sessão, a página não fica em cache. Só com a flag
 * `consultations`.
 */
export default async function ConsultationsPage({
  params,
  searchParams,
}: PageProps<'/[locale]/agora/consultas'>) {
  const { locale } = await params;
  setRequestLocale(locale);
  if (!isFlagOn(await getFlags(locale), 'consultations')) notFound();
  const t = await getTranslations('consultations');
  const query = await searchParams;
  const closed = searchParam(query, 'fase') === 'fechadas';
  const cursor = searchParam(query, 'cursor');
  // Sem sessão, o cliente não envia token e a API responde como ao público.
  const page = await load(async () =>
    (await authedApi(locale)).consultations.list({
      phase: closed ? 'closed' : 'open',
      limit: 10,
      ...(cursor && { cursor }),
    }),
  );

  const tabs = [
    { key: 'open', href: PATH, active: !closed },
    { key: 'closed', href: `${PATH}?fase=fechadas`, active: closed },
  ] as const;

  return (
    <PageShell>
      <PageHeader title={t('title')} intro={t('intro')} crumbs={[{ label: t('title') }]}>
        <p className="max-w-3xl text-body-sm text-fg-muted">{t('privacy')}</p>
        {config.civicUrl && (
          <p className="max-w-3xl text-body-sm text-fg">
            {t('civic.note')}{' '}
            <a
              href={`${config.civicUrl}/consultas`}
              className="text-link underline underline-offset-2"
            >
              {t('civic.open')}
            </a>
          </p>
        )}
      </PageHeader>

      <nav aria-label={t('phases.label')}>
        <ul className="flex flex-wrap gap-2">
          {tabs.map((tab) => (
            <li key={tab.key}>
              <Link
                href={tab.href}
                aria-current={tab.active ? 'page' : undefined}
                className={cn(
                  'inline-flex min-h-11 items-center rounded-full border px-4 text-body-sm font-semibold',
                  tab.active
                    ? 'border-brand bg-brand text-on-brand'
                    : 'border-line text-fg hover:bg-fg/5',
                )}
              >
                {t(`phases.${tab.key}`)}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      {!page.ok ? (
        <ErrorState message={t('error')} />
      ) : page.data.data.length === 0 ? (
        <EmptyState message={t(closed ? 'empty.closed' : 'empty.open')} />
      ) : (
        <ul
          aria-label={t(closed ? 'phases.closed' : 'phases.open')}
          className="flex flex-col gap-4"
        >
          {page.data.data.map((c) => (
            <li key={c.id}>
              <ConsultationSummary c={c} locale={locale} />
            </li>
          ))}
        </ul>
      )}
      {page.ok && (
        <CursorPagination
          path={PATH}
          filters={{ fase: closed ? 'fechadas' : undefined }}
          cursor={cursor}
          nextCursor={page.data.nextCursor}
        />
      )}
    </PageShell>
  );
}
