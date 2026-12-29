import { formatDate } from '@republica/localization';
import { Button, Card, cn, EmptyState, ErrorState, FormMessage } from '@republica/ui';
import type { ConsoleMember, ConsoleMemberListQuery } from '@republica/validation';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getLocale, getTranslations } from 'next-intl/server';
import { authedApi } from '@/lib/auth/server';
import { decideMemberAction } from '@/lib/console/actions';
import { canManageMembers, isWritable, loadOrganization } from '@/lib/console/load';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('console.members');
  return { title: t('title') };
}

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;

/** As listas da página: pedidos, filiados, simpatizantes e recusados. */
const TABS = {
  pending: { status: 'pending', kind: 'member' },
  members: { status: 'approved', kind: 'member' },
  supporters: { status: 'approved', kind: 'supporter' },
  rejected: { status: 'rejected', kind: 'member' },
} as const satisfies Record<string, ConsoleMemberListQuery>;
type Tab = keyof typeof TABS;

async function Member({
  slug,
  member,
  writable,
}: {
  slug: string;
  member: ConsoleMember;
  writable: boolean;
}) {
  const t = await getTranslations('console.members');
  const locale = await getLocale();
  const country = member.territory.diasporaCountry ?? '';
  const where = member.territory.municipality
    ? member.territory.municipality.name
    : country
      ? t('diaspora', {
          country: new Intl.DisplayNames([locale], { type: 'region' }).of(country) ?? country,
        })
      : null;
  const headingId = `membro-${member.userId}`;
  const date = (iso: string | null) => formatDate(iso, locale) ?? '';
  return (
    <li>
      <article aria-labelledby={headingId} className="flex flex-col gap-3 py-4">
        <h2 id={headingId} className="font-heading text-h6 text-fg">
          {member.displayName ?? t('noName')}
        </h2>
        <p className="flex flex-wrap gap-x-3 gap-y-1 text-caption text-fg-muted">
          {where && <span>{where}</span>}
          <span>
            {member.kind === 'supporter'
              ? t('followingSince', { date: date(member.requestedAt) })
              : t('requestedAt', { date: date(member.requestedAt) })}
          </span>
          {member.kind === 'member' && member.decidedAt && (
            <span>{t('decidedAt', { date: date(member.decidedAt) })}</span>
          )}
        </p>
        {member.partyDeclarationAt && (
          <p className="text-caption text-fg-muted">
            {t('partyDeclaration', { date: date(member.partyDeclarationAt) })}
          </p>
        )}
        {member.status === 'rejected' && member.decisionNote && (
          <p className="text-body-sm text-fg">{member.decisionNote}</p>
        )}
        {member.status === 'pending' && writable && (
          <div className="flex flex-wrap items-start gap-3">
            <form action={decideMemberAction}>
              <input type="hidden" name="slug" value={slug} />
              <input type="hidden" name="userId" value={member.userId} />
              <input type="hidden" name="decision" value="approve" />
              <Button type="submit" size="sm">
                {t('approve')}
              </Button>
            </form>
            <details className="min-w-0 flex-1 rounded-md border border-line px-3">
              <summary className="min-h-11 cursor-pointer content-center text-body-sm font-semibold text-fg">
                {t('reject')}
              </summary>
              <form action={decideMemberAction} className="flex flex-col gap-3 pb-3">
                <input type="hidden" name="slug" value={slug} />
                <input type="hidden" name="userId" value={member.userId} />
                <input type="hidden" name="decision" value="reject" />
                <label
                  htmlFor={`nota-${member.userId}`}
                  className="text-body-sm font-semibold text-fg"
                >
                  {t('note')}
                </label>
                <textarea
                  id={`nota-${member.userId}`}
                  name="note"
                  maxLength={500}
                  rows={3}
                  className="rounded-md border border-line bg-canvas px-3 py-2 text-body text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
                />
                <div>
                  <Button type="submit" size="sm" variant="secondary">
                    {t('confirmReject')}
                  </Button>
                </div>
              </form>
            </details>
          </div>
        )}
      </article>
    </li>
  );
}

/**
 * Membros de uma organização (ADR-019, 3B.6a): os pedidos de filiação (a direção aprova ou
 * recusa), os filiados, os simpatizantes e os recusados. Só para quem tem `member:manage`
 * na organização; a API volta a verificar e avisa a pessoa de cada decisão.
 */
export default async function MembersPage({ params, searchParams }: PageProps<'/[slug]/membros'>) {
  const org = await loadOrganization((await params).slug);
  if (!org) return null; // o layout já mostra o erro
  if (!canManageMembers(org)) notFound();
  const t = await getTranslations('console.members');
  const query = await searchParams;
  const wanted = first(query.ver) ?? 'pending';
  const tab: Tab = wanted in TABS ? (wanted as Tab) : 'pending';
  const cursor = first(query.cursor);
  const result = first(query.resultado);
  const error = first(query.erro);
  const page = await (
    await authedApi()
  ).console.members
    .list(org.slug, { ...TABS[tab], ...(cursor && { cursor }) })
    .catch(() => null);
  const base = `/${org.slug}/membros`;

  return (
    <div className="flex max-w-3xl flex-col gap-5">
      <header className="flex flex-col gap-2">
        <h1 className="font-heading text-h2 text-fg">{t('title')}</h1>
        <p className="text-body text-fg-muted">{t('intro')}</p>
      </header>
      {(result === 'approve' || result === 'reject') && (
        <FormMessage tone="success">{t(`done.${result}`)}</FormMessage>
      )}
      {error && (
        <FormMessage tone="error">
          {t.has(`errors.${error}`) ? t(`errors.${error}`) : t('errors.unavailable')}
        </FormMessage>
      )}
      <nav aria-label={t('filter')}>
        <ul className="flex flex-wrap gap-2">
          {(Object.keys(TABS) as Tab[]).map((key) => (
            <li key={key}>
              <Link
                href={key === 'pending' ? base : `${base}?ver=${key}`}
                aria-current={key === tab ? 'page' : undefined}
                className={cn(
                  'inline-flex min-h-11 items-center rounded-full border px-4 text-body-sm font-semibold',
                  key === tab
                    ? 'border-transparent bg-fg text-canvas'
                    : 'border-line text-fg hover:bg-fg/5',
                )}
              >
                {t(`tabs.${key}`)}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <Card className="px-5">
        {!page ? (
          <ErrorState message={t('error')} />
        ) : page.data.length === 0 ? (
          <EmptyState message={t('empty')} />
        ) : (
          <ul aria-label={t(`tabs.${tab}`)} className="divide-y divide-line">
            {page.data.map((member) => (
              <Member
                key={member.userId}
                slug={org.slug}
                member={member}
                writable={isWritable(org)}
              />
            ))}
          </ul>
        )}
      </Card>
      {page?.nextCursor && (
        <Link
          href={`${base}?${new URLSearchParams({ ...(tab !== 'pending' && { ver: tab }), cursor: page.nextCursor })}`}
          className="inline-flex min-h-11 items-center self-start text-body-sm font-semibold text-link underline underline-offset-2"
        >
          {t('more')}
        </Link>
      )}
    </div>
  );
}
