import { ApiClientError } from '@republica/api-client';
import { formatDateTime, formatNumber, formatPercent } from '@republica/localization/format';
import { Button, cn, EmptyState, FormMessage, LoadingState } from '@republica/ui';
import {
  idSchema,
  type Consultation,
  type ConsultationAnswer,
  type ConsultationQuestion,
} from '@republica/validation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from '@tanstack/react-router';
import { MapPin } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useLocale, useTranslations } from 'use-intl';
import { LoadError } from '@/components/content';
import { useApi } from '@/lib/api';
import { config } from '@/lib/config';
import { openExternal } from '@/lib/external';
import { useFlag, useFlags } from '@/lib/flags';
import { useSession } from '@/lib/session';

const KEY = ['consultations'] as const;
type Phase = 'open' | 'closed';
type Draft = Record<string, { optionIds?: string[]; value?: number; text?: string }>;
const REFUSALS: readonly string[] = ['already_answered', 'closed', 'members_only', 'out_of_scope'];

/** Mensagem de uma recusa: o motivo da API, sem rede ou erro geral. */
function refusalKey(error: unknown): string {
  if (!(error instanceof ApiClientError)) return 'errors.unavailable';
  if (error.code === 'NETWORK_ERROR') return 'offlineDesktop';
  if (error.code === 'VALIDATION_ERROR') return 'errors.form';
  const issue = error.details.find((d) => d.path === 'consultation')?.issue;
  return issue && REFUSALS.includes(issue) ? `errors.${issue}` : 'errors.unavailable';
}

function Meta({ c }: { c: Consultation }) {
  const t = useTranslations('consultations');
  const locale = useLocale();
  const date = formatDateTime(c.closesAt, locale) ?? '';
  return (
    <div className="flex flex-col gap-1">
      {(c.scope !== 'national' || c.audience === 'members') && (
        <p className="inline-flex w-fit items-center gap-1.5 rounded-full bg-link/10 px-3 py-1 text-caption text-link">
          <MapPin aria-hidden className="size-3.5" />
          {c.scope === 'national'
            ? t('membersOnly')
            : t(`scope.${c.scope}`, { name: c.territory?.name ?? '' })}
        </p>
      )}
      <p className="flex flex-wrap gap-x-4 text-caption text-fg-muted">
        <span>{c.phase === 'open' ? t('openUntil', { date }) : t('closedOn', { date })}</span>
        <span>{t('participants', { count: c.participants })}</span>
        <span>{t('questionsCount', { count: c.questions.length })}</span>
      </p>
    </div>
  );
}

/** Rota /consultas (entrega 2.7c): abertas ou fechadas. Só com a flag `consultations`. */
export function ConsultationsPage() {
  const t = useTranslations('consultations');
  const tp = useTranslations('polls');
  const ts = useTranslations('states');
  const flags = useFlags();
  const enabled = useFlag('consultations');
  const api = useApi();
  const { status } = useSession();
  const [phase, setPhase] = useState<Phase>('open');
  const list = useQuery({
    queryKey: [...KEY, 'list', phase, status],
    queryFn: () => api.consultations.list({ phase, limit: 50 }),
    enabled,
  });

  if (flags.isPending) return <LoadingState label={ts('loading')} className="m-8" />;
  if (!enabled) return <EmptyState message={t('empty.open')} className="m-8" />;

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6 p-8">
      <div className="flex flex-col gap-2">
        <h1 className="font-heading text-h3 text-fg">{t('title')}</h1>
        <p className="text-body-sm text-fg-muted">{t('intro')}</p>
      </div>
      <div role="group" aria-label={t('phases.label')} className="flex flex-wrap gap-2">
        {(['open', 'closed'] as const).map((p) => (
          <button
            key={p}
            type="button"
            aria-pressed={p === phase}
            onClick={() => setPhase(p)}
            className={cn(
              'inline-flex min-h-11 items-center rounded-full border px-4 text-body-sm font-semibold',
              p === phase ? 'border-brand bg-brand text-on-brand' : 'border-line text-fg',
            )}
          >
            {tp(`phases.${p}`)}
          </button>
        ))}
      </div>
      {list.isPending ? (
        <LoadingState label={ts('loading')} />
      ) : list.isError ? (
        <LoadError error={list.error} onRetry={() => void list.refetch()} />
      ) : list.data.data.length === 0 ? (
        <EmptyState message={t(`empty.${phase}`)} />
      ) : (
        <ul className="flex flex-col gap-4">
          {list.data.data.map((c) => (
            <li key={c.id}>
              <article
                aria-labelledby={`consulta-${c.id}`}
                className="flex flex-col gap-3 rounded-xl bg-card p-6 shadow-sm"
              >
                <h2 id={`consulta-${c.id}`} className="font-heading text-h5 text-fg">
                  <Link to="/consultas/$id" params={{ id: c.id }} className="hover:underline">
                    {c.title}
                  </Link>
                </h2>
                {c.proposal && (
                  <p className="text-body-sm text-fg-muted">
                    {t('onProposal', { title: c.proposal.title })}
                  </p>
                )}
                <Meta c={c} />
              </article>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function QuestionInput({
  q,
  index,
  value,
  error,
  onChange,
}: {
  q: ConsultationQuestion;
  index: number;
  value: Draft[string] | undefined;
  error: string | undefined;
  onChange: (next: Draft[string]) => void;
}) {
  const t = useTranslations('consultations');
  const base = `pergunta-${q.id}`;
  const title = (
    <>
      {index + 1}. {q.prompt}
      {!q.required && <span className="font-normal text-fg-muted"> {t('optional')}</span>}
    </>
  );
  const hint =
    q.kind === 'single_choice'
      ? t('chooseOne')
      : q.kind === 'multiple_choice'
        ? t('chooseUpTo', { count: q.maxChoices })
        : q.kind === 'scale'
          ? t('scaleHint')
          : t('textHint');
  const describedBy = [`${base}-ajuda`, error && `${base}-erro`].filter(Boolean).join(' ');
  const help = (
    <>
      <p id={`${base}-ajuda`} className="text-body-sm text-fg-muted">
        {hint}
      </p>
      {error && (
        <p id={`${base}-erro`} className="text-body-sm font-semibold text-negative">
          {error}
        </p>
      )}
    </>
  );
  if (q.kind === 'text') {
    return (
      <div className="flex flex-col gap-2">
        <label htmlFor={base} className="font-heading text-h6 text-fg">
          {title}
        </label>
        {help}
        <textarea
          id={base}
          rows={4}
          maxLength={1000}
          value={value?.text ?? ''}
          onChange={(e) => onChange({ text: e.target.value })}
          aria-describedby={describedBy}
          aria-invalid={error ? true : undefined}
          className="rounded-md border border-line bg-canvas px-3 py-2 text-body text-fg"
        />
      </div>
    );
  }
  const multiple = q.kind === 'multiple_choice';
  const items =
    q.kind === 'scale'
      ? [1, 2, 3, 4, 5].map((v) => ({
          value: String(v),
          label:
            v === 1 && q.scaleMinLabel
              ? `1 (${q.scaleMinLabel})`
              : v === 5 && q.scaleMaxLabel
                ? `5 (${q.scaleMaxLabel})`
                : String(v),
        }))
      : q.options.map((o) => ({ value: o.id, label: o.label }));
  const selected =
    q.kind === 'scale'
      ? value?.value !== undefined
        ? [String(value.value)]
        : []
      : (value?.optionIds ?? []);
  function toggle(v: string, checked: boolean) {
    if (q.kind === 'scale') return onChange({ value: Number(v) });
    if (!multiple) return onChange({ optionIds: [v] });
    onChange({ optionIds: checked ? [...selected, v] : selected.filter((s) => s !== v) });
  }
  return (
    <fieldset
      aria-describedby={describedBy}
      aria-invalid={error ? true : undefined}
      className="flex flex-col gap-2"
    >
      <legend className="font-heading text-h6 text-fg">{title}</legend>
      {help}
      <div className={cn('flex gap-2', q.kind === 'scale' ? 'flex-wrap' : 'flex-col')}>
        {items.map((item) => {
          const checked = selected.includes(item.value);
          return (
            <label
              key={item.value}
              className={cn(
                'flex min-h-11 cursor-pointer items-center gap-3 rounded-md border px-3 py-2 text-body text-fg',
                checked ? 'border-brand bg-brand/5' : 'border-line',
              )}
            >
              <input
                type={multiple ? 'checkbox' : 'radio'}
                name={base}
                value={item.value}
                checked={checked}
                disabled={multiple && !checked && selected.length >= q.maxChoices}
                onChange={(e) => toggle(item.value, e.target.checked)}
                className="size-5 shrink-0 accent-brand"
              />
              {item.label}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

/** Rascunho → respostas para a API (as opcionais vazias ficam de fora). */
function toAnswers(c: Consultation, draft: Draft): ConsultationAnswer['answers'] {
  return c.questions.flatMap((q): ConsultationAnswer['answers'] => {
    const d = draft[q.id];
    if (q.kind === 'text') {
      const text = d?.text?.trim();
      return text ? [{ questionId: q.id, text }] : [];
    }
    if (q.kind === 'scale') return d?.value ? [{ questionId: q.id, value: d.value }] : [];
    return d?.optionIds?.length ? [{ questionId: q.id, optionIds: d.optionIds }] : [];
  });
}

function Results({ c }: { c: Consultation }) {
  const t = useTranslations('consultations');
  const locale = useLocale();
  const byQuestion = new Map(c.results?.map((r) => [r.questionId, r]));
  if (c.participants === 0) return <p className="text-body text-fg-muted">{t('noParticipants')}</p>;
  return (
    <section aria-labelledby="resultados" className="flex flex-col gap-5">
      <h2 id="resultados" className="font-heading text-h4 text-fg">
        {t('results')}
      </h2>
      {c.questions.map((q, i) => {
        const r = byQuestion.get(q.id);
        const total = r?.answered ?? 0;
        const rows =
          q.kind === 'scale'
            ? (r?.scale ?? []).map((s) => ({
                key: String(s.value),
                label: String(s.value),
                count: s.count,
              }))
            : q.options.map((o) => ({
                key: o.id,
                label: o.label,
                count: r?.options.find((x) => x.optionId === o.id)?.count ?? 0,
              }));
        return (
          <div key={q.id} className="flex flex-col gap-2">
            <h3 className="font-heading text-h6 text-fg">
              {i + 1}. {q.prompt}
            </h3>
            {q.kind === 'text' ? (
              <p className="text-body-sm text-fg-muted">{t('comments', { count: total })}</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {rows.map((row) => {
                  const ratio = total > 0 ? row.count / total : 0;
                  return (
                    <li key={row.key} className="flex flex-col gap-1">
                      <p className="flex flex-wrap justify-between gap-x-3 text-body-sm">
                        <span className="font-semibold text-fg">{row.label}</span>
                        <span className="text-fg-muted">
                          {t('result', { count: row.count, percent: formatPercent(ratio, locale) })}
                        </span>
                      </p>
                      {/* Repete o número do texto: decorativa. */}
                      <div aria-hidden className="h-2 overflow-hidden rounded-full bg-fg/8">
                        <div
                          className="h-full rounded-full bg-brand"
                          style={{ width: `${Math.round(Math.min(ratio, 1) * 100)}%` }}
                        />
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
            {q.kind === 'scale' && r?.average != null && (
              <p className="text-body-sm text-fg">
                {t('average', { value: formatNumber(r.average, locale) })}
              </p>
            )}
          </div>
        );
      })}
    </section>
  );
}

/**
 * Rota /consultas/$id (entrega 2.7c): o questionário (validado antes de enviar), o aviso
 * conforme a situação ou os resultados. O desktop ainda não tem fila offline: sem rede,
 * diz que as respostas não foram enviadas.
 */
export function ConsultationPage() {
  const { id } = useParams({ from: '/consultas/$id' });
  const t = useTranslations('consultations');
  const locale = useLocale();
  const ts = useTranslations('states');
  const enabled = useFlag('consultations');
  const valid = idSchema.safeParse(id).success;
  const api = useApi();
  const client = useQueryClient();
  const { status } = useSession();
  const [draft, setDraft] = useState<Draft>({});
  const [missing, setMissing] = useState<string[]>([]);
  const query = useQuery({
    queryKey: [...KEY, 'detail', id, status],
    queryFn: () => api.consultations.get(id),
    enabled: enabled && valid,
  });
  const c = query.data;
  const answer = useMutation({
    mutationFn: () => api.me.consultations.answer(id, c ? toAnswers(c, draft) : []),
    onSettled: () => client.invalidateQueries({ queryKey: KEY }),
  });

  if (
    !valid ||
    (query.isError && query.error instanceof ApiClientError && query.error.status === 404)
  ) {
    return <EmptyState message={t('error')} className="m-8" />;
  }
  if (!c) {
    return query.isError ? (
      <LoadError error={query.error} onRetry={() => void query.refetch()} />
    ) : (
      <LoadingState label={ts('loading')} className="m-8" />
    );
  }
  const consultation = c;
  const closesAt = formatDateTime(consultation.closesAt, locale) ?? '';
  const open = consultation.phase === 'open';

  function submit(event: FormEvent) {
    event.preventDefault();
    const empty = consultation.questions
      .filter(
        (q) => q.required && toAnswers(consultation, { [q.id]: draft[q.id] ?? {} }).length === 0,
      )
      .map((q) => q.id);
    setMissing(empty);
    if (empty.length === 0) answer.mutate();
  }

  function body() {
    if (consultation.results) return <Results c={consultation} />;
    if (!open) return null;
    if (status !== 'signedIn') {
      return (
        <Link
          to="/entrar"
          className="inline-flex min-h-11 w-fit items-center rounded-md border border-line px-4 text-body-sm font-semibold text-fg"
        >
          {t('signIn')}
        </Link>
      );
    }
    if (consultation.me?.participated) {
      return (
        <p className="text-body text-fg">
          {t('answered')} {t('resultsLater', { date: closesAt })}
        </p>
      );
    }
    if (consultation.me && !consultation.me.eligible) {
      return (
        <p className="flex flex-wrap gap-x-2 text-body text-fg">
          {consultation.me.reason === 'out_of_scope' ? t('outOfScope') : t('membersNote')}
          {consultation.me.reason === 'members_only' && (
            <button
              type="button"
              className="text-link underline underline-offset-2"
              onClick={() => void openExternal(`${config.webUrl}/participar/membro`)}
            >
              {t('becomeMember')}
            </button>
          )}
        </p>
      );
    }
    return (
      <form onSubmit={submit} noValidate className="flex flex-col gap-6">
        <ol className="flex flex-col gap-6">
          {consultation.questions.map((q, i) => (
            <li key={q.id}>
              <QuestionInput
                q={q}
                index={i}
                value={draft[q.id]}
                error={missing.includes(q.id) ? t('errors.required') : undefined}
                onChange={(next) => setDraft({ ...draft, [q.id]: next })}
              />
            </li>
          ))}
        </ol>
        {missing.length > 0 && <FormMessage tone="error">{t('requiredMissing')}</FormMessage>}
        <div>
          <Button type="submit" disabled={answer.isPending}>
            {answer.isPending ? t('submitting') : t('submit')}
          </Button>
        </div>
      </form>
    );
  }

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6 p-8">
      <Link to="/consultas" className="text-body-sm font-semibold text-link hover:underline">
        {t('all')}
      </Link>
      <div className="flex flex-col gap-2">
        <h1 className="font-heading text-h3 text-fg">{consultation.title}</h1>
        {consultation.proposal && (
          <p className="text-body text-fg-muted">
            {t('onProposal', { title: consultation.proposal.title })}
          </p>
        )}
        {consultation.description && (
          <p className="text-body whitespace-pre-line text-fg-muted">{consultation.description}</p>
        )}
        <Meta c={consultation} />
      </div>
      {answer.isSuccess && <FormMessage tone="success">{t('thanks')}</FormMessage>}
      {answer.isError && <FormMessage tone="error">{t(refusalKey(answer.error))}</FormMessage>}
      <section className="flex flex-col gap-4 rounded-xl bg-card p-6 shadow-sm">{body()}</section>
      <p className="text-caption text-fg-muted">{t('indicative')}</p>
      <p className="text-body-sm text-fg-muted">{t('privacy')}</p>
    </div>
  );
}
