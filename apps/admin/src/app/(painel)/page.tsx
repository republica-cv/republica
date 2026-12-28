import { Card } from '@republica/ui';
import { ArrowRight } from 'lucide-react';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import type { Row } from '@republica/management/components/content-list';
import { ContentList } from '@republica/management/components/content-list';
import { canSee } from '@/lib/access';
import { authedApi, getMe } from '@/lib/auth/server';
import { documentRows, postRows, proposalRows } from '@/lib/rows';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.dashboard');
  return { title: t('title') };
}

const LATEST = 5;

const PENDING_MAX = 100;

/**
 * Os conteúdos alterados mais recentemente, por tipo, e os pedidos de membro pendentes,
 * só das secções a que a conta tem acesso.
 */
export default async function DashboardPage() {
  const t = await getTranslations('admin');
  const me = await getMe();
  const permissions = me?.permissions ?? [];
  const api = await authedApi();
  const safe = (p: Promise<Row[]>) =>
    p.then((rows) => ({ rows, failed: false })).catch(() => ({ rows: [] as Row[], failed: true }));
  const all = [
    {
      key: 'proposals',
      href: '/propostas',
      load: () => api.cms.proposals.list({ limit: LATEST }).then((p) => proposalRows(p.data)),
    },
    {
      key: 'posts',
      href: '/noticias',
      load: () => api.cms.posts.list({ limit: LATEST }).then((p) => postRows(p.data)),
    },
    {
      key: 'documents',
      href: '/documentos',
      load: () => api.cms.documents.list({ limit: LATEST }).then((p) => documentRows(p.data)),
    },
  ] as const;
  const visible = all.filter((s) => canSee(permissions, s.key));
  const sections = await Promise.all(
    visible.map(async (s) => ({ key: s.key, href: s.href, ...(await safe(s.load())) })),
  );
  const pending = canSee(permissions, 'members')
    ? await api.admin.memberships
        .list({ status: 'pending', limit: PENDING_MAX })
        .then((p) => ({ count: p.data.length, more: p.nextCursor !== null }))
        .catch(() => null)
    : undefined;

  return (
    <div className="flex max-w-6xl flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h1 className="font-editorial text-h2 text-fg">
          {t('dashboard.greeting', { name: me?.profile.displayName ?? t('user.noName') })}
        </h1>
        <p className="text-body text-fg-muted">{t('dashboard.intro')}</p>
      </header>
      {pending !== undefined && (
        <Card className="p-5">
          <section
            aria-labelledby="sec-members"
            className="flex flex-wrap items-center justify-between gap-3"
          >
            <div className="flex flex-col gap-1">
              <h2 id="sec-members" className="font-heading text-h5 text-fg">
                {t('nav.members')}
              </h2>
              <p className="text-body-sm text-fg">
                {pending === null
                  ? t('members.error')
                  : pending.more
                    ? t('dashboard.pendingMembersMany', { count: PENDING_MAX })
                    : t('dashboard.pendingMembers', { count: pending.count })}
              </p>
            </div>
            <Link
              href="/membros"
              className="inline-flex min-h-11 items-center gap-1 text-body-sm font-semibold text-link hover:underline"
            >
              {t('dashboard.seeRequests')}
              <ArrowRight aria-hidden className="size-4" />
            </Link>
          </section>
        </Card>
      )}
      <div className="grid gap-6 desktop:grid-cols-3">
        {sections.map((s) => (
          <Card key={s.key} className="p-5">
            <section aria-labelledby={`sec-${s.key}`} className="flex flex-col gap-4">
              <div className="flex items-center justify-between gap-3">
                <h2 id={`sec-${s.key}`} className="font-heading text-h5 text-fg">
                  {t(`nav.${s.key}`)}
                </h2>
                <Link
                  href={s.href}
                  className="inline-flex min-h-11 items-center gap-1 text-body-sm font-semibold text-link hover:underline"
                >
                  {t('dashboard.seeAll')}
                  <ArrowRight aria-hidden className="size-4" />
                </Link>
              </div>
              <ContentList rows={s.rows} failed={s.failed} label={t(`nav.${s.key}`)} />
            </section>
          </Card>
        ))}
      </div>
    </div>
  );
}
