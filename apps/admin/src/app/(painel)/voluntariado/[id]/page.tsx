import { formatDateTime } from '@republica/localization/format';
import { Button, ErrorState, FormMessage } from '@republica/ui';
import { ArrowLeft, ExternalLink } from 'lucide-react';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { OpportunityForm } from '@republica/management/components/opportunity-form';
import { OpportunityStatusBadge } from '@republica/management/components/opportunity-status';
import { canSee } from '@/lib/access';
import { authedApi, getMe } from '@/lib/auth/server';
import { loadOr404, loadTerritory } from '@/lib/cms/load';
import { config } from '@/lib/config';
import { opportunityCommandAction } from '@/lib/volunteering/actions';
import { updateOpportunityAction } from '@/lib/volunteering/actions';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.volunteering');
  return { title: t('title') };
}

const LOCALE = 'pt-PT';
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;

function Panel({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section
      aria-labelledby={id}
      className="flex flex-col gap-3 rounded-lg border border-line bg-card p-5"
    >
      <h2 id={id} className="font-heading text-h5 text-fg">
        {title}
      </h2>
      {children}
    </section>
  );
}

/** Botão de uma ação sobre a oportunidade (ou uma candidatura), sem JavaScript. */
function Command({
  id,
  command,
  label,
  variant,
  applicationId,
}: {
  id: string;
  command: 'open' | 'close' | 'delete' | 'notify' | 'accept' | 'decline';
  label: string;
  variant: 'primary' | 'secondary' | 'ghost';
  applicationId?: string;
}) {
  return (
    <form action={opportunityCommandAction}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="command" value={command} />
      {applicationId && <input type="hidden" name="applicationId" value={applicationId} />}
      <Button type="submit" size="sm" variant={variant} className="w-full">
        {label}
      </Button>
    </form>
  );
}

/**
 * Uma oportunidade no painel (entrega 2.10b): editar, abrir ou fechar, apagar o rascunho,
 * avisar os voluntários compatíveis (uma vez) e decidir as candidaturas (a pedido: ver a
 * lista fica na auditoria).
 */
export default async function OpportunityPage({
  params,
  searchParams,
}: PageProps<'/voluntariado/[id]'>) {
  const { id } = await params;
  const t = await getTranslations('admin.volunteering');
  const tv = await getTranslations('volunteering');
  const te = await getTranslations('admin.editor');
  const query = await searchParams;
  const me = await getMe();
  const allowed = me !== null && canSee(me.permissions, 'volunteering');
  const back = (
    <Link
      href="/voluntariado"
      className="inline-flex min-h-11 items-center gap-1 self-start text-body-sm font-semibold text-link hover:underline"
    >
      <ArrowLeft aria-hidden className="size-4" />
      {te('back')}
    </Link>
  );
  if (!allowed) {
    return (
      <div className="flex max-w-3xl flex-col gap-5">
        {back}
        <h1 className="font-editorial text-h2 text-fg">{t('title')}</h1>
        <ErrorState message={te('errors.forbidden')} />
      </div>
    );
  }

  const api = await authedApi();
  const o = await loadOr404(() => api.admin.volunteering.get(id));
  const showApplications = first(query.candidaturas) === '1';
  const applications = showApplications
    ? await api.admin.volunteering.applications(o.id).catch(() => null)
    : null;
  const done = first(query.feito);
  const error = first(query.erro);
  const errorText = !error
    ? null
    : t.has(`errors.${error}`)
      ? t(`errors.${error}`)
      : te.has(`errors.${error}`)
        ? te(`errors.${error}`)
        : te('errors.unavailable');

  return (
    <div className="flex max-w-6xl flex-col gap-5">
      {back}
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <OpportunityStatusBadge status={o.status} />
        </div>
        <h1 className="font-editorial text-h2 text-fg">{o.title}</h1>
        <p className="text-body-sm text-fg-muted">{t('counts', o.applications)}</p>
        {o.status !== 'draft' && (
          <a
            href={`${config.webUrl}/participar/voluntario/${o.slug}`}
            className="inline-flex min-h-11 items-center gap-1 self-start text-body-sm font-semibold text-link hover:underline"
          >
            {t('viewOnSite')}
            <ExternalLink aria-hidden className="size-4" />
          </a>
        )}
      </div>
      {done && t.has(`done.${done}`) && (
        <FormMessage tone="success">
          {t(`done.${done}`, { count: Number(first(query.avisados) ?? 0) })}
        </FormMessage>
      )}
      {errorText && <FormMessage tone="error">{errorText}</FormMessage>}

      <div className="grid gap-6 desktop:grid-cols-[1fr_20rem] desktop:items-start">
        <div className="order-2 min-w-0 desktop:order-1">
          <OpportunityForm
            opportunity={o}
            territory={await loadTerritory()}
            action={updateOpportunityAction}
          />
        </div>
        <div className="order-1 flex flex-col gap-6 desktop:order-2">
          {o.status !== 'open' ? (
            <Panel id="sec-abrir" title={o.status === 'draft' ? t('open') : t('reopen')}>
              <p className="text-body-sm text-fg-muted">{t('openHint')}</p>
              <Command
                id={o.id}
                command="open"
                label={o.status === 'draft' ? t('open') : t('reopen')}
                variant="primary"
              />
              {o.status === 'draft' && (
                <Command id={o.id} command="delete" label={t('delete')} variant="secondary" />
              )}
            </Panel>
          ) : (
            <>
              <Panel id="sec-avisar" title={t('notify')}>
                {o.notifiedAt ? (
                  <p className="text-body-sm text-fg-muted">
                    {t('notifiedOn', { date: formatDateTime(o.notifiedAt, LOCALE) ?? '' })}
                  </p>
                ) : (
                  <>
                    <p className="text-body-sm text-fg-muted">{t('notifyHint')}</p>
                    <Command id={o.id} command="notify" label={t('notify')} variant="primary" />
                  </>
                )}
              </Panel>
              <Panel id="sec-fechar" title={t('close')}>
                <p className="text-body-sm text-fg-muted">{t('closeHint')}</p>
                <Command id={o.id} command="close" label={t('close')} variant="secondary" />
              </Panel>
            </>
          )}
          {o.status !== 'draft' && (
            <Panel id="sec-candidaturas" title={t('applications')}>
              {!showApplications ? (
                <>
                  <p className="text-body-sm text-fg-muted">{t('applicationsHint')}</p>
                  <Link
                    href={`/voluntariado/${o.id}?candidaturas=1#sec-candidaturas`}
                    className="inline-flex min-h-11 items-center text-body-sm font-semibold text-link hover:underline"
                  >
                    {t('showApplications')}
                  </Link>
                </>
              ) : !applications ? (
                <ErrorState message={te('errors.unavailable')} />
              ) : applications.data.length === 0 ? (
                <p className="text-body-sm text-fg-muted">{t('noApplications')}</p>
              ) : (
                <ul className="flex flex-col divide-y divide-line">
                  {applications.data.map((a) => (
                    <li key={a.id} className="flex flex-col gap-1 py-3">
                      <p className="font-semibold text-fg">{a.displayName ?? t('noName')}</p>
                      {a.email && (
                        <a
                          href={`mailto:${a.email}`}
                          className="text-body-sm text-link underline underline-offset-2"
                        >
                          {a.email}
                        </a>
                      )}
                      <p className="text-caption text-fg-muted">
                        {[a.municipality, a.diasporaCountry].filter(Boolean).join(' · ')}
                        {' · '}
                        {tv(`applications.status.${a.status}`)}
                      </p>
                      {a.message && <p className="text-body-sm text-fg">{a.message}</p>}
                      {a.status === 'pending' && (
                        <div className="flex gap-2">
                          <Command
                            id={o.id}
                            applicationId={a.id}
                            command="accept"
                            label={t('accept')}
                            variant="primary"
                          />
                          <Command
                            id={o.id}
                            applicationId={a.id}
                            command="decline"
                            label={t('decline')}
                            variant="ghost"
                          />
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          )}
        </div>
      </div>
    </div>
  );
}
