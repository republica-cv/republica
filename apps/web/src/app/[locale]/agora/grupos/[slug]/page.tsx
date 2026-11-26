import { ApiClientError } from '@republica/api-client';
import { formatDate } from '@republica/localization/format';
import {
  buttonVariants,
  Card,
  EmptyState,
  ErrorState,
  FormMessage,
  SubmitButton,
} from '@republica/ui';
import { slugSchema, type Group } from '@republica/validation';
import { MessageSquarePlus, Users } from 'lucide-react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { cache } from 'react';
import { authorName, DebateItem } from '@/components/agora/items';
import { PageHeader, PageShell } from '@/components/content/page-header';
import { CursorPagination } from '@/components/content/pagination';
import { ReportDetails } from '@/components/content/report';
import { ClientMessages } from '@/i18n/client-messages';
import { Link } from '@/i18n/navigation';
import { load } from '@/lib/api';
import { groupMembershipAction } from '@/lib/agora/actions';
import { groupPath } from '@/lib/agora/paths';
import { signInPath } from '@/lib/auth/paths';
import { authedApi } from '@/lib/auth/server';
import { getFlags, isFlagOn } from '@/lib/flags';
import { pageAlternates, searchParam } from '@/lib/seo';

/** O grupo (uma vez por pedido); null se não existe ou foi ocultado. */
const loadGroup = cache(async (locale: string, slug: string): Promise<Group | null | 'error'> => {
  if (!slugSchema.safeParse(slug).success) return null;
  try {
    return await (await authedApi(locale)).groups.get(slug);
  } catch (e) {
    return e instanceof ApiClientError && e.status === 404 ? null : 'error';
  }
});

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/agora/grupos/[slug]'>): Promise<Metadata> {
  const { locale, slug } = await params;
  const g = await loadGroup(locale, slug);
  const t = await getTranslations({ locale, namespace: 'agora.groups' });
  if (!g || g === 'error') return { title: t('title') };
  return {
    title: g.name,
    description: g.description,
    alternates: pageAlternates(groupPath(slug), locale, { translations: false }),
  };
}

/**
 * Um grupo da Ágora (entrega 2.8b): descrição, entrar e sair, denunciar e os debates do
 * grupo. Quem faz parte pode abrir debates nele. Sem cache. Só com a flag `agora`.
 */
export default async function GroupPage({
  params,
  searchParams,
}: PageProps<'/[locale]/agora/grupos/[slug]'>) {
  const { locale, slug } = await params;
  setRequestLocale(locale);
  if (!isFlagOn(await getFlags(locale), 'agora')) notFound();
  const g = await loadGroup(locale, slug);
  if (!g) notFound();
  const t = await getTranslations('agora');
  const tNav = await getTranslations('nav');
  const query = await searchParams;
  const crumbs = [
    { label: tNav('agora'), href: '/agora' },
    { label: t('groups.title'), href: '/agora/grupos' },
  ];

  if (g === 'error') {
    return (
      <PageShell>
        <PageHeader title={t('groups.title')} crumbs={crumbs} />
        <ErrorState message={t('groups.error')} />
      </PageShell>
    );
  }

  const cursor = searchParam(query, 'cursor');
  const debates = await load(async () =>
    (await authedApi(locale)).debates.list({
      group: g.slug,
      sort: 'active',
      limit: 12,
      ...(cursor && { cursor }),
    }),
  );
  const member = g.me?.member ?? false;
  const created = formatDate(g.createdAt, locale) ?? '';

  return (
    <PageShell>
      <PageHeader title={g.name} crumbs={[...crumbs, { label: g.name }]}>
        <p className="max-w-3xl whitespace-pre-line text-body text-fg">{g.description}</p>
        <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-caption text-fg-muted">
          <span className="inline-flex items-center gap-1">
            <Users aria-hidden className="size-3.5" />
            {t('groups.members', { count: g.memberCount })}
          </span>
          <span>{t('groups.debates', { count: g.debateCount })}</span>
          <span>{t('groups.createdBy', { name: await authorName(g.creator) })}</span>
          <time dateTime={g.createdAt}>{t('groups.createdOn', { date: created })}</time>
        </p>
      </PageHeader>

      {searchParam(query, 'novo') === '1' && (
        <FormMessage tone="success">{t('groups.created')}</FormMessage>
      )}
      {searchParam(query, 'erro') === 'adesao' && (
        <FormMessage tone="error">{t('errors.unavailable')}</FormMessage>
      )}

      <Card className="flex flex-col gap-3 p-5">
        {g.me === null ? (
          <p className="text-body-sm text-fg">
            {t.rich('groups.signInToJoin', {
              link: (chunks) => (
                <Link
                  href={signInPath(groupPath(g.slug))}
                  className="font-semibold text-link underline underline-offset-2"
                >
                  {chunks}
                </Link>
              ),
            })}
          </p>
        ) : (
          <>
            {member && (
              <p className="text-body-sm font-semibold text-positive">
                {g.me.role === 'owner' ? t('groups.owner') : t('groups.joined')}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-3">
              {member && (
                <Link
                  href={`/agora/debates/novo?grupo=${encodeURIComponent(g.slug)}`}
                  className={buttonVariants({ className: 'gap-2' })}
                >
                  <MessageSquarePlus aria-hidden className="size-4" />
                  {t('groups.openDebateHere')}
                </Link>
              )}
              <form action={groupMembershipAction}>
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="groupId" value={g.id} />
                <input type="hidden" name="slug" value={g.slug} />
                <input type="hidden" name="join" value={member ? '0' : '1'} />
                <SubmitButton
                  variant={member ? 'ghost' : 'primary'}
                  label={member ? t('groups.leave') : t('groups.join')}
                  pending={t('groups.saving')}
                />
              </form>
            </div>
            {g.me.role !== 'owner' && (
              <ClientMessages namespaces={['comments']}>
                <ReportDetails
                  target={{ groupId: g.id }}
                  label={t('groups.report')}
                  title={t('groups.reportTitle')}
                />
              </ClientMessages>
            )}
          </>
        )}
      </Card>

      <section aria-labelledby="grupo-debates" className="flex flex-col gap-3">
        <h2 id="grupo-debates" className="font-heading text-h4 text-fg">
          {t('groups.groupDebates')}
        </h2>
        <Card className="p-5">
          {!debates.ok ? (
            <ErrorState message={t('debates.error')} />
          ) : debates.data.data.length === 0 ? (
            <EmptyState message={t('debates.emptyGroup')} />
          ) : (
            <ul className="divide-y divide-line">
              {debates.data.data.map((d) => (
                <li key={d.id} className="py-4 first:pt-0 last:pb-0">
                  <DebateItem debate={d} showGroup={false} />
                </li>
              ))}
            </ul>
          )}
        </Card>
        {debates.ok && (
          <CursorPagination
            path={groupPath(g.slug)}
            filters={{}}
            cursor={cursor}
            nextCursor={debates.data.nextCursor}
          />
        )}
      </section>
    </PageShell>
  );
}
