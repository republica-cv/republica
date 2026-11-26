import { buttonVariants, Card, EmptyState, ErrorState, FormMessage } from '@republica/ui';
import { MessageSquarePlus } from 'lucide-react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { DebateItem } from '@/components/agora/items';
import { ListTabs } from '@/components/content/tabs';
import { PageHeader, PageShell } from '@/components/content/page-header';
import { CursorPagination } from '@/components/content/pagination';
import { Link } from '@/i18n/navigation';
import { load } from '@/lib/api';
import { authedApi } from '@/lib/auth/server';
import { getFlags, isFlagOn } from '@/lib/flags';
import { pageAlternates, searchParam } from '@/lib/seo';

const PATH = '/agora/debates';

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/agora/debates'>): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'agora.debates' });
  return { title: t('title'), description: t('intro'), alternates: pageAlternates(PATH, locale) };
}

/**
 * Debates da Ágora (entrega 2.8b): com atividade mais recente ou os mais novos. Sem cache
 * (um debate acabado de abrir aparece logo). Só com a flag `agora`.
 */
export default async function DebatesPage({
  params,
  searchParams,
}: PageProps<'/[locale]/agora/debates'>) {
  const { locale } = await params;
  setRequestLocale(locale);
  if (!isFlagOn(await getFlags(locale), 'agora')) notFound();
  const t = await getTranslations('agora');
  const tNav = await getTranslations('nav');
  const query = await searchParams;
  const recent = searchParam(query, 'ordem') === 'recentes';
  const cursor = searchParam(query, 'cursor');
  const removed = searchParam(query, 'apagado') === '1';
  const page = await load(async () =>
    (await authedApi(locale)).debates.list({
      sort: recent ? 'recent' : 'active',
      limit: 12,
      ...(cursor && { cursor }),
    }),
  );

  return (
    <PageShell>
      <PageHeader
        title={t('debates.title')}
        intro={t('debates.intro')}
        crumbs={[{ label: tNav('agora'), href: '/agora' }, { label: t('debates.title') }]}
      >
        <div>
          <Link href="/agora/debates/novo" className={buttonVariants({ className: 'gap-2' })}>
            <MessageSquarePlus aria-hidden className="size-4" />
            {t('openDebate')}
          </Link>
        </div>
      </PageHeader>

      {removed && <FormMessage tone="success">{t('debates.removed')}</FormMessage>}

      <ListTabs
        label={t('debates.sort.label')}
        tabs={[
          { key: 'active', label: t('debates.sort.active'), href: PATH, active: !recent },
          {
            key: 'recent',
            label: t('debates.sort.recent'),
            href: `${PATH}?ordem=recentes`,
            active: recent,
          },
        ]}
      />

      <Card className="p-5">
        {!page.ok ? (
          <ErrorState message={t('debates.error')} />
        ) : page.data.data.length === 0 ? (
          <EmptyState message={t('debates.empty')} />
        ) : (
          <ul className="divide-y divide-line">
            {page.data.data.map((d) => (
              <li key={d.id} className="py-4 first:pt-0 last:pb-0">
                <DebateItem debate={d} headingLevel={2} />
              </li>
            ))}
          </ul>
        )}
      </Card>
      {page.ok && (
        <CursorPagination
          path={PATH}
          filters={{ ordem: recent ? 'recentes' : undefined }}
          cursor={cursor}
          nextCursor={page.data.nextCursor}
        />
      )}
    </PageShell>
  );
}
