import { formatDateTime } from '@republica/localization/format';
import { Button, buttonVariants, ErrorState, FormMessage } from '@republica/ui';
import type { AdminConsultation } from '@republica/validation';
import { ArrowLeft, FileBarChart } from 'lucide-react';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { ConsultationForm } from '@republica/management/components/consultation-form';
import { PollPhaseBadge } from '@republica/management/components/poll-phase';
import { canSee } from '@/lib/access';
import { authedApi, getMe } from '@/lib/auth/server';
import { loadOr404 } from '@/lib/cms/load';
import { consultationCommandAction } from '@/lib/consultations/actions';
import { loadConsultationFormData } from '@/lib/consultations/load';
import { updateConsultationAction } from '@/lib/consultations/actions';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.consultations');
  return { title: t('title') };
}

const LOCALE = 'pt-PT';
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;

function Command({
  id,
  command,
  label,
  variant,
}: {
  id: string;
  command: 'publish' | 'close' | 'delete';
  label: string;
  variant: 'primary' | 'secondary' | 'destructive';
}) {
  return (
    <form action={consultationCommandAction}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="command" value={command} />
      <Button type="submit" size="sm" variant={variant} className="w-full">
        {label}
      </Button>
    </form>
  );
}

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

/** Questionário e regras de uma consulta publicada (já não mudam). */
async function Summary({ c }: { c: AdminConsultation }) {
  const t = await getTranslations('admin.consultations');
  const tc = await getTranslations('consultations');
  const tPolls = await getTranslations('admin.polls');
  return (
    <Panel id="sec-questionario" title={t('sections.questions')}>
      {c.description && (
        <p className="text-body whitespace-pre-line text-fg-muted">{c.description}</p>
      )}
      <ol className="flex list-decimal flex-col gap-3 pl-5">
        {c.questions.map((q) => (
          <li key={q.id} className="text-body-sm text-fg">
            <p className="font-semibold">
              {q.prompt}
              {!q.required && <span className="font-normal text-fg-muted"> {tc('optional')}</span>}
            </p>
            <p className="text-fg-muted">
              {t(`kinds.${q.kind}`)}
              {q.options.length > 0 && `: ${q.options.map((o) => o.label).join(' · ')}`}
            </p>
          </li>
        ))}
      </ol>
      <dl className="grid gap-x-4 gap-y-1 text-body-sm sm:grid-cols-[auto_1fr]">
        <dt className="font-semibold text-fg">{t('fields.scope')}</dt>
        <dd className="text-fg-muted">
          {tc(`scope.${c.scope}`, { name: c.territory?.name ?? '' })}
        </dd>
        <dt className="font-semibold text-fg">{t('fields.audience')}</dt>
        <dd className="text-fg-muted">{tPolls(`audience.${c.audience}`)}</dd>
        <dt className="font-semibold text-fg">{t('fields.resultsVisibility')}</dt>
        <dd className="text-fg-muted">{tPolls(`resultsVisibility.${c.resultsVisibility}`)}</dd>
      </dl>
      <p className="text-caption text-fg-muted">{t('locked')}</p>
    </Panel>
  );
}

/**
 * Uma consulta no painel (entrega 2.7b). Rascunho: editar, publicar ou apagar. Publicada:
 * só leitura, com "fechar agora" enquanto está aberta e o relatório depois de fechar.
 */
export default async function ConsultationPage({
  params,
  searchParams,
}: PageProps<'/consultas/[id]'>) {
  const { id } = await params;
  const t = await getTranslations('admin.consultations');
  const tPolls = await getTranslations('admin.polls');
  const tc = await getTranslations('consultations');
  const te = await getTranslations('admin.editor');
  const query = await searchParams;
  const me = await getMe();
  const allowed = me !== null && canSee(me.permissions, 'consultations');
  const back = (
    <Link
      href="/consultas"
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
  const c = await loadOr404(() => api.admin.consultations.get(id));
  const done = first(query.feito);
  const error = first(query.erro);
  const errorText = !error
    ? null
    : t.has(`errors.${error}`)
      ? t(`errors.${error}`)
      : error === 'already_published'
        ? t('errors.locked')
        : te.has(`errors.${error}`)
          ? te(`errors.${error}`)
          : te('errors.unavailable');
  const date = formatDateTime(c.closesAt, LOCALE);
  const closing = !date
    ? t('noClosesAt')
    : c.phase === 'closed'
      ? t('closedOn', { date })
      : t('closesOn', { date });

  return (
    <div className="flex max-w-6xl flex-col gap-5">
      {back}
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <PollPhaseBadge phase={c.phase} />
        </div>
        <h1 className="font-editorial text-h2 text-fg">{c.title}</h1>
        <p className="flex flex-wrap gap-x-4 text-body-sm text-fg-muted">
          <span>{closing}</span>
          {c.proposal && <span>{tc('onProposal', { title: c.proposal.title })}</span>}
          {c.phase !== 'draft' && <span>{tc('participants', { count: c.participants })}</span>}
        </p>
      </div>
      {done && t.has(`done.${done}`) && (
        <FormMessage tone="success">{t(`done.${done}`)}</FormMessage>
      )}
      {errorText && <FormMessage tone="error">{errorText}</FormMessage>}

      <div className="grid gap-6 desktop:grid-cols-[1fr_20rem] desktop:items-start">
        <div className="order-2 min-w-0 desktop:order-1">
          {c.phase === 'draft' ? (
            <ConsultationForm
              consultation={c}
              action={updateConsultationAction}
              {...await loadConsultationFormData()}
              owner="platform"
            />
          ) : (
            <Summary c={c} />
          )}
        </div>
        <div className="order-1 flex flex-col gap-6 desktop:order-2">
          {c.phase === 'draft' && (
            <Panel id="sec-publicar" title={tPolls('publish')}>
              <p className="text-body-sm text-fg-muted">{tPolls('publishHint')}</p>
              <Command id={c.id} command="publish" label={tPolls('publish')} variant="primary" />
              <Command id={c.id} command="delete" label={tPolls('delete')} variant="secondary" />
            </Panel>
          )}
          {c.phase === 'open' && (
            <Panel id="sec-fechar" title={tPolls('close')}>
              <p className="text-body-sm text-fg-muted">{tPolls('closeHint')}</p>
              <p className="text-body-sm text-fg-muted">{t('resultsHidden')}</p>
              <Command id={c.id} command="close" label={tPolls('close')} variant="destructive" />
            </Panel>
          )}
          {c.phase === 'closed' && (
            <Panel id="sec-relatorio" title={t('report')}>
              <p className="text-body-sm text-fg-muted">{t('reportIntro')}</p>
              <Link
                href={`/consultas/${c.id}/relatorio`}
                className={buttonVariants({ size: 'sm' })}
              >
                <FileBarChart aria-hidden />
                {t('report')}
              </Link>
            </Panel>
          )}
        </div>
      </div>
    </div>
  );
}
