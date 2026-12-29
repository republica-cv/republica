import { formatDateTime, formatNumber, formatPercent } from '@republica/localization/format';
import { buttonVariants, Card, EmptyState, ErrorState, FormMessage } from '@republica/ui';
import type { AdminConsultation, ConsultationReport, Territory } from '@republica/validation';
import { Download, FileBarChart, Plus } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import type { EditorAction } from '../form';
import { ConsultationForm } from './consultation-form';
import { Pagination } from './content-list';
import type { ParticipationOwner } from './poll-form';
import { PollPhaseBadge } from './poll-phase';
import {
  BackLink,
  Command,
  commandErrorText,
  isPollPhase,
  Panel,
  ParticipationBadges,
  PhaseFilter,
} from './poll-screens';

/**
 * Os ecrãs de gestão das consultas (entregas 2.7b e 3B.7b), iguais no painel da plataforma e
 * no de cada organização (como as sondagens, em poll-screens.tsx).
 */

const LOCALE = 'pt-PT';
type Phase = AdminConsultation['phase'];
export { isPollPhase as isConsultationPhase };

/** Dados do formulário: o território (âmbito) e as propostas do dono (nenhuma na plataforma). */
export interface ConsultationFormData {
  territory: Territory;
  proposals: { id: string; title: string }[];
}

async function closingText(c: { closesAt: string | null; phase: Phase }) {
  const t = await getTranslations('admin.consultations');
  const date = formatDateTime(c.closesAt, LOCALE);
  if (!date) return t('noClosesAt');
  return c.phase === 'closed' ? t('closedOn', { date }) : t('closesOn', { date });
}

/** Âmbito, se não for nacional. */
async function scopeLabel(c: AdminConsultation) {
  const tc = await getTranslations('consultations');
  return c.scope === 'national'
    ? undefined
    : tc(`scope.${c.scope}`, { name: c.territory?.name ?? '' });
}

/** Lista das consultas: rascunhos, abertas e fechadas, mais recentes primeiro. */
export async function ConsultationListScreen({
  base,
  allowed,
  page,
  phase,
  cursor,
  done,
  error,
}: {
  base: string;
  allowed: boolean;
  page: { data: AdminConsultation[]; nextCursor: string | null } | null;
  phase: Phase | undefined;
  cursor: string | undefined;
  done: string | undefined;
  error: string | undefined;
}) {
  const t = await getTranslations('admin.consultations');
  const tPolls = await getTranslations('admin.polls');
  const tc = await getTranslations('consultations');
  const te = await getTranslations('admin.editor.errors');
  const rows = await Promise.all(
    (page?.data ?? []).map(async (c) => ({
      c,
      closing: await closingText(c),
      scope: await scopeLabel(c),
    })),
  );

  return (
    <div className="flex max-w-4xl flex-col gap-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="font-editorial text-h2 text-fg">{t('title')}</h1>
          <p className="text-body text-fg-muted">{t('intro')}</p>
        </div>
        {allowed && (
          <Link href={`${base}/nova`} className={buttonVariants({ size: 'sm' })}>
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
          <PhaseFilter base={base} phase={phase} label={t('filter')} />
          <Card className="px-5">
            {!page ? (
              <ErrorState message={t('error')} />
            ) : page.data.length === 0 ? (
              <EmptyState message={tPolls('empty')} />
            ) : (
              <ul aria-label={tPolls(`phases.${phase ?? 'all'}`)} className="divide-y divide-line">
                {rows.map(({ c, closing, scope }) => (
                  <li key={c.id} className="flex flex-col gap-2 py-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <PollPhaseBadge phase={c.phase} />
                      <ParticipationBadges
                        audience={c.audience}
                        visibility={c.visibility}
                        extra={scope}
                      />
                    </div>
                    <h2 className="font-heading text-h6 text-fg">
                      <Link href={`${base}/${c.id}`} className="hover:underline">
                        {c.title}
                      </Link>
                    </h2>
                    <p className="flex flex-wrap gap-x-4 text-caption text-fg-muted">
                      <span>{closing}</span>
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
              path={base}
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

/** Criar uma consulta (rascunho, com o questionário). */
export async function ConsultationNewScreen({
  base,
  allowed,
  owner,
  action,
  formData,
  hidden,
}: {
  base: string;
  allowed: boolean;
  owner: ParticipationOwner;
  action: EditorAction;
  formData: ConsultationFormData;
  hidden?: Record<string, string> | undefined;
}) {
  const t = await getTranslations('admin.consultations');
  const te = await getTranslations('admin.editor');
  return (
    <div className="flex max-w-3xl flex-col gap-5">
      <BackLink href={base} label={te('back')} />
      <h1 className="font-editorial text-h2 text-fg">{t('new')}</h1>
      {allowed ? (
        <ConsultationForm
          consultation={null}
          action={action}
          {...formData}
          owner={owner}
          hidden={hidden}
        />
      ) : (
        <ErrorState message={te('errors.forbidden')} />
      )}
    </div>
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
        <dt className="font-semibold text-fg">{t('fields.visibility')}</dt>
        <dd className="text-fg-muted">{tPolls(`visibility.${c.visibility}`)}</dd>
        <dt className="font-semibold text-fg">{t('fields.resultsVisibility')}</dt>
        <dd className="text-fg-muted">{tPolls(`resultsVisibility.${c.resultsVisibility}`)}</dd>
      </dl>
      <p className="text-caption text-fg-muted">{t('locked')}</p>
    </Panel>
  );
}

/**
 * Uma consulta no painel. Rascunho: editar, publicar ou apagar. Publicada: só leitura, com
 * "fechar agora" enquanto está aberta e o relatório depois de fechar. Sem permissão
 * (`consultation` null): o aviso.
 */
export async function ConsultationDetailScreen({
  base,
  consultation: c,
  owner,
  done,
  error,
  updateAction,
  commandAction,
  formData,
  hidden,
  writable = true,
}: {
  base: string;
  consultation: AdminConsultation | null;
  owner: ParticipationOwner;
  done: string | undefined;
  error: string | undefined;
  updateAction: EditorAction;
  commandAction: (form: FormData) => Promise<void>;
  /** Só para os rascunhos (o formulário). */
  formData: ConsultationFormData | null;
  hidden?: Record<string, string> | undefined;
  /** Organização suspensa ou arquivada: só leitura. */
  writable?: boolean;
}) {
  const t = await getTranslations('admin.consultations');
  const tPolls = await getTranslations('admin.polls');
  const tc = await getTranslations('consultations');
  const te = await getTranslations('admin.editor');
  const back = <BackLink href={base} label={te('back')} />;
  if (!c) {
    return (
      <div className="flex max-w-3xl flex-col gap-5">
        {back}
        <h1 className="font-editorial text-h2 text-fg">{t('title')}</h1>
        <ErrorState message={te('errors.forbidden')} />
      </div>
    );
  }
  const errorText = await commandErrorText(error, 'admin.consultations');
  const closing = await closingText(c);
  const editable = writable && c.phase === 'draft' && formData !== null;

  return (
    <div className="flex max-w-6xl flex-col gap-5">
      {back}
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <PollPhaseBadge phase={c.phase} />
          <ParticipationBadges audience={c.audience} visibility={c.visibility} />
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
          {editable && formData ? (
            <ConsultationForm
              consultation={c}
              action={updateAction}
              {...formData}
              owner={owner}
              hidden={hidden}
            />
          ) : (
            <Summary c={c} />
          )}
        </div>
        <div className="order-1 flex flex-col gap-6 desktop:order-2">
          {writable && c.phase === 'draft' && (
            <Panel id="sec-publicar" title={tPolls('publish')}>
              <p className="text-body-sm text-fg-muted">{tPolls('publishHint')}</p>
              <Command
                id={c.id}
                command="publish"
                label={tPolls('publish')}
                variant="primary"
                action={commandAction}
                hidden={hidden}
              />
              <Command
                id={c.id}
                command="delete"
                label={tPolls('delete')}
                variant="secondary"
                action={commandAction}
                hidden={hidden}
              />
            </Panel>
          )}
          {writable && c.phase === 'open' && (
            <Panel id="sec-fechar" title={tPolls('close')}>
              <p className="text-body-sm text-fg-muted">{tPolls('closeHint')}</p>
              <p className="text-body-sm text-fg-muted">{t('resultsHidden')}</p>
              <Command
                id={c.id}
                command="close"
                label={tPolls('close')}
                variant="destructive"
                action={commandAction}
                hidden={hidden}
              />
            </Panel>
          )}
          {c.phase === 'closed' && (
            <Panel id="sec-relatorio" title={t('report')}>
              <p className="text-body-sm text-fg-muted">{t('reportIntro')}</p>
              <Link href={`${base}/${c.id}/relatorio`} className={buttonVariants({ size: 'sm' })}>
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

export type ReportFailure = 'forbidden' | 'not_closed' | 'unavailable';

/**
 * Relatório de uma consulta fechada: resultados por pergunta e os comentários anónimos, sem
 * ordem temporal. Abrir o relatório fica na auditoria (API).
 */
export async function ConsultationReportScreen({
  base,
  id,
  report,
  failure,
}: {
  base: string;
  id: string;
  report: ConsultationReport | null;
  failure: ReportFailure | null;
}) {
  const t = await getTranslations('admin.consultations');
  const tc = await getTranslations('consultations');
  const te = await getTranslations('admin.editor');
  const back = <BackLink href={`${base}/${id}`} label={te('back')} />;

  if (!report) {
    return (
      <div className="flex max-w-3xl flex-col gap-5">
        {back}
        <h1 className="font-editorial text-h2 text-fg">{t('report')}</h1>
        <ErrorState
          message={
            failure === 'not_closed'
              ? t('errors.not_closed')
              : te(`errors.${failure === 'forbidden' ? 'forbidden' : 'unavailable'}`)
          }
        />
      </div>
    );
  }
  const c = report.consultation;
  const byQuestion = new Map(c.results?.map((x) => [x.questionId, x]));
  const commentsOf = new Map(report.comments.map((g) => [g.questionId, g.texts]));

  return (
    <div className="flex max-w-4xl flex-col gap-6">
      {back}
      <header className="flex flex-col gap-2">
        <h1 className="font-editorial text-h2 text-fg">
          {t('report')}: {c.title}
        </h1>
        <p className="text-body text-fg-muted">{t('reportIntro')}</p>
        <p className="text-body-sm text-fg">{tc('participants', { count: c.participants })}</p>
        <div>
          <a
            href={`${base}/${c.id}/relatorio.csv`}
            download
            className={buttonVariants({ variant: 'secondary', size: 'sm' })}
          >
            <Download aria-hidden />
            {t('downloadCsv')}
          </a>
        </div>
      </header>

      <ol className="flex flex-col gap-6">
        {c.questions.map((q, i) => {
          const res = byQuestion.get(q.id);
          const total = res?.answered ?? 0;
          const rows =
            q.kind === 'scale'
              ? (res?.scale ?? []).map((s) => ({
                  key: String(s.value),
                  label: String(s.value),
                  count: s.count,
                }))
              : q.options.map((o) => ({
                  key: o.id,
                  label: o.label,
                  count: res?.options.find((x) => x.optionId === o.id)?.count ?? 0,
                }));
          const texts = commentsOf.get(q.id) ?? [];
          return (
            <li key={q.id}>
              <section
                aria-labelledby={`pergunta-${q.id}`}
                className="flex flex-col gap-3 rounded-lg border border-line bg-card p-5"
              >
                <h2 id={`pergunta-${q.id}`} className="font-heading text-h5 text-fg">
                  {i + 1}. {q.prompt}
                </h2>
                <p className="text-caption text-fg-muted">{t(`kinds.${q.kind}`)}</p>
                {q.kind === 'text' ? (
                  texts.length === 0 ? (
                    <p className="text-body-sm text-fg-muted">{t('noComments')}</p>
                  ) : (
                    <ul
                      aria-label={t('commentsTitle', { prompt: q.prompt })}
                      className="flex flex-col gap-2"
                    >
                      {texts.map((text, j) => (
                        <li
                          key={j}
                          className="rounded-md bg-canvas-subtle p-3 text-body-sm whitespace-pre-line text-fg"
                        >
                          {text}
                        </li>
                      ))}
                    </ul>
                  )
                ) : (
                  <table className="w-full text-left text-body-sm">
                    <thead className="text-fg-muted">
                      <tr>
                        <th scope="col" className="py-1 font-semibold">
                          {t('csv.answer')}
                        </th>
                        <th scope="col" className="py-1 text-right font-semibold">
                          {t('csv.count')}
                        </th>
                        <th scope="col" className="py-1 text-right font-semibold">
                          {t('csv.percent')}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line text-fg">
                      {rows.map((row) => (
                        <tr key={row.key}>
                          <th scope="row" className="py-1 font-normal">
                            {row.label}
                          </th>
                          <td className="py-1 text-right">{formatNumber(row.count, LOCALE)}</td>
                          <td className="py-1 text-right">
                            {formatPercent(total > 0 ? row.count / total : 0, LOCALE)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
                {q.kind === 'scale' && res?.average !== null && res?.average !== undefined && (
                  <p className="text-body-sm text-fg">
                    {tc('average', { value: formatNumber(res.average, LOCALE) })}
                  </p>
                )}
                {q.kind === 'multiple_choice' && (
                  <p className="text-caption text-fg-muted">
                    {tc('multipleNote', { count: q.maxChoices })}
                  </p>
                )}
              </section>
            </li>
          );
        })}
      </ol>
      <p className="text-caption text-fg-muted">{tc('indicative')}</p>
    </div>
  );
}
