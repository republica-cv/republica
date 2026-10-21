import { Card } from '@republica/ui';
import { ArrowRight } from 'lucide-react';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import type { Row } from '@/components/content-list';
import { ContentList } from '@/components/content-list';
import { authedApi, getMe } from '@/lib/auth/server';
import { documentRows, postRows, proposalRows } from '@/lib/rows';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.dashboard');
  return { title: t('title') };
}

const LATEST = 5;

/** Os conteúdos alterados mais recentemente, por tipo. */
export default async function DashboardPage() {
  const t = await getTranslations('admin');
  const me = await getMe();
  const { cms } = await authedApi();
  const safe = (p: Promise<Row[]>) =>
    p.then((rows) => ({ rows, failed: false })).catch(() => ({ rows: [] as Row[], failed: true }));
  const [proposals, posts, documents] = await Promise.all([
    safe(cms.proposals.list({ limit: LATEST }).then((p) => proposalRows(p.data))),
    safe(cms.posts.list({ limit: LATEST }).then((p) => postRows(p.data))),
    safe(cms.documents.list({ limit: LATEST }).then((p) => documentRows(p.data))),
  ]);
  const sections = [
    { key: 'proposals', href: '/propostas', ...proposals },
    { key: 'posts', href: '/noticias', ...posts },
    { key: 'documents', href: '/documentos', ...documents },
  ] as const;

  return (
    <div className="flex max-w-6xl flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h1 className="font-editorial text-h2 text-fg">
          {t('dashboard.greeting', { name: me?.profile.displayName ?? t('user.noName') })}
        </h1>
        <p className="text-body text-fg-muted">{t('dashboard.intro')}</p>
      </header>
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
