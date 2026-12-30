import { buttonVariants, Card, EmptyState, ErrorState } from '@republica/ui';
import { ArrowRight, MessageSquarePlus, Users } from 'lucide-react';
import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { DebateItem, GroupItem } from '@/components/agora/items';
import { ComingSoon } from '@/components/content/coming-soon';
import { PageHeader, PageShell } from '@/components/content/page-header';
import { Link } from '@/i18n/navigation';
import { load, serverApi } from '@/lib/api';
import { getPublicFlags, isFlagOn } from '@/lib/flags';
import { pageAlternates } from '@/lib/seo';

const PATH = '/agora';

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/agora'>): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale });
  return {
    title: t('nav.agora'),
    description: t('agora.intro'),
    alternates: pageAlternates(PATH, locale),
  };
}

const sectionLink =
  'inline-flex min-h-11 items-center gap-1 text-body-sm font-semibold text-link hover:underline';

/**
 * Ágora (entrega 2.8b): debates com atividade, grupos e, com as flags, sondagens e
 * consultas. Página pública em cache (ISR). Sem a flag `agora`, continua "em construção",
 * com as sondagens e as consultas que já se respondem.
 */
export default async function AgoraPage({ params }: PageProps<'/[locale]/agora'>) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations();
  const flags = await getPublicFlags();
  const polls = isFlagOn(flags, 'polls');
  const consultations = isFlagOn(flags, 'consultations');
  // A agenda da plataforma (3B.8a): os eventos abertos a todos.
  const events = isFlagOn(flags, 'events');
  const more = (polls || consultations || events) && (
    <div className="flex flex-wrap gap-3">
      {polls && (
        <Link href="/agora/sondagens" className={buttonVariants({ variant: 'secondary' })}>
          {t('polls.agoraLink')}
        </Link>
      )}
      {consultations && (
        <Link href="/agora/consultas" className={buttonVariants({ variant: 'secondary' })}>
          {t('consultations.agoraLink')}
        </Link>
      )}
      {events && (
        <Link href="/agora/eventos" className={buttonVariants({ variant: 'secondary' })}>
          {t('agenda.agoraLink')}
        </Link>
      )}
    </div>
  );

  if (!isFlagOn(flags, 'agora')) {
    return (
      <ComingSoon label={t('nav.agora')}>
        {more && (
          <div className="flex flex-col items-center gap-3 rounded-lg border border-line bg-card p-5">
            <p className="text-body text-fg">{t('polls.agoraNote')}</p>
            {more}
          </div>
        )}
      </ComingSoon>
    );
  }

  const api = serverApi(locale);
  const [debates, groups] = await Promise.all([
    load(() => api.debates.list({ sort: 'active', limit: 5 })),
    load(() => api.groups.list({ limit: 6 })),
  ]);

  return (
    <PageShell>
      <PageHeader
        title={t('nav.agora')}
        intro={t('agora.intro')}
        crumbs={[{ label: t('nav.agora') }]}
      >
        <p className="max-w-3xl text-body-sm text-fg-muted">
          {t.rich('agora.rules', {
            rules: (chunks) => (
              <Link href="/termos" className="text-link underline underline-offset-2">
                {chunks}
              </Link>
            ),
          })}
        </p>
        <div className="flex flex-wrap gap-3">
          <Link href="/agora/debates/novo" className={buttonVariants({ className: 'gap-2' })}>
            <MessageSquarePlus aria-hidden className="size-4" />
            {t('agora.openDebate')}
          </Link>
          <Link
            href="/agora/grupos"
            className={buttonVariants({ variant: 'secondary', className: 'gap-2' })}
          >
            <Users aria-hidden className="size-4" />
            {t('agora.hub.allGroups')}
          </Link>
        </div>
      </PageHeader>

      <section aria-labelledby="agora-debates" className="flex flex-col gap-3">
        <h2 id="agora-debates" className="font-heading text-h4 text-fg">
          {t('agora.hub.debates')}
        </h2>
        <Card className="p-5">
          {!debates.ok ? (
            <ErrorState message={t('agora.debates.error')} />
          ) : debates.data.data.length === 0 ? (
            <EmptyState message={t('agora.debates.empty')} />
          ) : (
            <ul className="divide-y divide-line">
              {debates.data.data.map((d) => (
                <li key={d.id} className="py-4 first:pt-0 last:pb-0">
                  <DebateItem debate={d} />
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Link href="/agora/debates" className={sectionLink}>
          {t('agora.hub.allDebates')}
          <ArrowRight aria-hidden className="size-4" />
        </Link>
      </section>

      <section aria-labelledby="agora-grupos" className="flex flex-col gap-3">
        <h2 id="agora-grupos" className="font-heading text-h4 text-fg">
          {t('agora.hub.groups')}
        </h2>
        {!groups.ok ? (
          <ErrorState message={t('agora.groups.error')} />
        ) : groups.data.data.length === 0 ? (
          <EmptyState message={t('agora.groups.empty')} />
        ) : (
          <ul className="grid gap-4 tablet:grid-cols-2 desktop:grid-cols-3">
            {groups.data.data.map((g) => (
              <li key={g.id}>
                <GroupItem group={g} />
              </li>
            ))}
          </ul>
        )}
        <Link href="/agora/grupos" className={sectionLink}>
          {t('agora.hub.allGroups')}
          <ArrowRight aria-hidden className="size-4" />
        </Link>
      </section>

      {more && (
        <section aria-labelledby="agora-mais" className="flex flex-col gap-3">
          <h2 id="agora-mais" className="font-heading text-h4 text-fg">
            {t('agora.hub.more')}
          </h2>
          {more}
        </section>
      )}
    </PageShell>
  );
}
