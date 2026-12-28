import { formatDateTime } from '@republica/localization/format';
import { buttonVariants, Card, cn, EmptyState, ErrorState, FormMessage } from '@republica/ui';
import { ADMIN_POLL_PHASES, type AdminConsultation } from '@republica/validation';
import { Plus } from 'lucide-react';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import { Pagination } from '@republica/management/components/content-list';
import { PollPhaseBadge } from '@republica/management/components/poll-phase';
import { canSee } from '@/lib/access';
import { authedApi, getMe } from '@/lib/auth/server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.consultations');
  return { title: t('title') };
}

const LOCALE = 'pt-PT';
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;
type Phase = AdminConsultation['phase'];
const isPhase = (v: string | undefined): v is Phase =>
  (ADMIN_POLL_PHASES as readonly string[]).includes(v ?? '');

/**
 * Consultas no painel (entrega 2.7b): rascunhos, abertas e fechadas, mais recentes
 * primeiro. Só com `consultation:manage` (a API volta a verificar cada pedido).
 */
export default async function ConsultationsPage({ searchParams }: PageProps<'/consultas'>) {
  const t = await getTranslations('admin.consultations');
  const tPhases = await getTranslations('admin.polls');
  const tc = await getTranslations('consultations');
  const te = await getTranslations('admin.editor.errors');
  const query = await searchParams;
  const fase = first(query.fase);
  const phase = isPhase(fase) ? fase : undefined;
  const cursor = first(query.cursor);
  const me = await getMe();
  const allowed = me !== null && canSee(me.permissions, 'consultations');
  const api = allowed ? (await authedApi()).admin.consultations : null;
  const page = api
    ? await api.list({ ...(phase && { phase }), ...(cursor && { cursor }) }).catch(() => null)
    : null;
  /** Data de fecho conforme a fase (um rascunho pode não a ter ainda). */
  const closing = (c: AdminConsultation) => {
    const date = formatDateTime(c.closesAt, LOCALE);
    if (!date) return t('noClosesAt');
    return c.phase === 'closed' ? t('closedOn', { date }) : t('closesOn', { date });
  };
  const done = first(query.feito);
  const error = first(query.erro);

  return (
    <div className="flex max-w-4xl flex-col gap-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="font-editorial text-h2 text-fg">{t('title')}</h1>
          <p className="text-body text-fg-muted">{t('intro')}</p>
        </div>
        {allowed && (
          <Link href="/consultas/nova" className={buttonVariants({ size: 'sm' })}>
            <Plus aria-hidden />
            {t('new')}
          </Link>
        )}
      </header>
      {done && t.has(`done.${done}`) && (
        <FormMessage tone="success">{t(`done.${done}`)}</FormMessage>
      )}
      {error && (
        <FormMessage tone="error">{te.has(error) ? te(error) : te('unavailable')}</FormMessage>
      )}
      {!allowed ? (
        <ErrorState message={te('forbidden')} />
      ) : (
        <>
          <nav aria-label={t('filter')}>
            <ul className="flex flex-wrap gap-2">
              {([undefined, ...ADMIN_POLL_PHASES] as const).map((p) => (
                <li key={p ?? 'all'}>
                  <Link
                    href={p ? `/consultas?fase=${p}` : '/consultas'}
                    aria-current={p === phase ? 'page' : undefined}
                    className={cn(
                      'inline-flex min-h-11 items-center rounded-full border px-4 text-body-sm font-semibold',
                      p === phase
                        ? 'border-transparent bg-fg text-canvas'
                        : 'border-line text-fg hover:bg-canvas-subtle',
                    )}
                  >
                    {tPhases(`phases.${p ?? 'all'}`)}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <Card className="px-5">
            {!page ? (
              <ErrorState message={t('error')} />
            ) : page.data.length === 0 ? (
              <EmptyState message={tPhases('empty')} />
            ) : (
              <ul aria-label={tPhases(`phases.${phase ?? 'all'}`)} className="divide-y divide-line">
                {page.data.map((c) => (
                  <li key={c.id} className="flex flex-col gap-2 py-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <PollPhaseBadge phase={c.phase} />
                      {(c.audience === 'members' || c.scope !== 'national') && (
                        <span className="rounded-full bg-link/10 px-3 py-1 text-caption text-link">
                          {c.scope === 'national'
                            ? tc('membersOnly')
                            : tc(`scope.${c.scope}`, { name: c.territory?.name ?? '' })}
                        </span>
                      )}
                    </div>
                    <h2 className="font-heading text-h6 text-fg">
                      <Link href={`/consultas/${c.id}`} className="hover:underline">
                        {c.title}
                      </Link>
                    </h2>
                    <p className="flex flex-wrap gap-x-4 text-caption text-fg-muted">
                      <span>{closing(c)}</span>
                      <span>{t('questionsCount', { count: c.questions.length })}</span>
                      {c.proposal && <span>{tc('onProposal', { title: c.proposal.title })}</span>}
                      {c.phase !== 'draft' && (
                        <span>{tc('participants', { count: c.participants })}</span>
                      )}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          {page && (
            <Pagination
              path="/consultas"
              filters={{ fase: phase }}
              cursor={cursor}
              nextCursor={page.nextCursor}
            />
          )}
        </>
      )}
    </div>
  );
}
