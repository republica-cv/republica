import { cn, EmptyState, ErrorState } from '@republica/ui';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getLocale, getTranslations } from 'next-intl/server';
import Link from 'next/link';
import { ConsultationSummary } from '@/components/consultation';
import { Page } from '@/components/shell';
import { authedApi, getFlags, load } from '@/lib/auth/server';
import { consultationsPath } from '@/lib/consultations/paths';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('consultations');
  return { title: t('title') };
}

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

/**
 * Consultas (entrega 2.12, como na web 2.7b): abertas ou fechadas, mais recentes primeiro;
 * o questionário abre na página de cada consulta. Só com a flag `consultations`.
 */
export default async function ConsultationsPage({ searchParams }: PageProps<'/consultas'>) {
  if ((await getFlags()).consultations !== true) notFound();
  const t = await getTranslations('consultations');
  const tPages = await getTranslations('pagination');
  const locale = await getLocale();
  const query = await searchParams;
  const closed = first(query.fase) === 'fechadas';
  const cursor = first(query.cursor);
  const page = await load(async () =>
    (await authedApi()).consultations.list({
      phase: closed ? 'closed' : 'open',
      limit: 10,
      ...(cursor && { cursor }),
    }),
  );
  const tabs = [
    { key: 'open', href: consultationsPath({}), active: !closed },
    { key: 'closed', href: consultationsPath({ closed: true }), active: closed },
  ] as const;
  const next = page.ok ? page.data.nextCursor : null;

  return (
    <Page>
      <header className="flex flex-col gap-2">
        <h1 className="font-editorial text-h2 text-fg">{t('title')}</h1>
        <p className="max-w-3xl text-body text-fg-muted">{t('intro')}</p>
        <p className="max-w-3xl text-body-sm text-fg-muted">{t('privacy')}</p>
      </header>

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
      {(next || cursor) && (
        <nav aria-label={tPages('label')} className="flex flex-wrap justify-between gap-3">
          {cursor && (
            <Link
              href={consultationsPath({ closed })}
              className="text-link underline underline-offset-2"
            >
              {tPages('first')}
            </Link>
          )}
          {next && (
            <Link
              href={`${consultationsPath({ closed })}${closed ? '&' : '?'}cursor=${encodeURIComponent(next)}`}
              className="text-link underline underline-offset-2"
            >
              {tPages('more')}
            </Link>
          )}
        </nav>
      )}
    </Page>
  );
}
