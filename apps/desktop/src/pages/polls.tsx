import { ApiClientError } from '@republica/api-client';
import { formatDateTime, formatPercent } from '@republica/localization/format';
import { Button, cn, EmptyState, FormMessage, LoadingState } from '@republica/ui';
import type { Poll } from '@republica/validation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Lock } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useLocale, useTranslations } from 'use-intl';
import { LoadError } from '@/components/content';
import { useApi } from '@/lib/api';
import { config } from '@/lib/config';
import { openExternal } from '@/lib/external';
import { useFlag, useFlags } from '@/lib/flags';
import { useSession } from '@/lib/session';

const KEY = ['polls'] as const;
type Phase = 'open' | 'closed';
type Refusal = 'already_answered' | 'closed' | 'members_only' | 'too_many' | 'invalid';
const REFUSALS: readonly string[] = [
  'already_answered',
  'closed',
  'members_only',
  'too_many',
  'invalid',
];

/** Mensagem de uma recusa: o motivo da API, sem rede ou erro geral. */
function refusalKey(error: unknown): string {
  if (!(error instanceof ApiClientError)) return 'errors.unavailable';
  if (error.code === 'NETWORK_ERROR') return 'offlineDesktop';
  const issue = error.details.find((d) => d.path === 'poll' || d.path === 'body.optionIds')?.issue;
  return issue && REFUSALS.includes(issue) ? `errors.${issue as Refusal}` : 'errors.unavailable';
}

function Results({ poll }: { poll: Poll }) {
  const t = useTranslations('polls');
  const locale = useLocale();
  const counts = new Map(poll.results?.options.map((o) => [o.optionId, o.count]));
  return (
    <section aria-labelledby={`resultados-${poll.id}`} className="flex flex-col gap-3">
      <h3 id={`resultados-${poll.id}`} className="font-heading text-h6 text-fg">
        {t('results')}
      </h3>
      {poll.participants === 0 ? (
        <p className="text-body-sm text-fg-muted">{t('noParticipants')}</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {poll.options.map((o) => {
            const count = counts.get(o.id) ?? 0;
            const ratio = count / poll.participants;
            return (
              <li key={o.id} className="flex flex-col gap-1">
                <p className="flex flex-wrap justify-between gap-x-3 text-body-sm">
                  <span className="font-semibold text-fg">{o.label}</span>
                  <span className="text-fg-muted">
                    {t('result', { count, percent: formatPercent(ratio, locale) })}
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
      {poll.maxChoices > 1 && (
        <p className="text-caption text-fg-muted">
          {t('multipleNote', { count: poll.maxChoices })}
        </p>
      )}
    </section>
  );
}

/** Uma sondagem: pergunta, estado e, conforme a situação, resposta, aviso ou resultados. */
function PollCard({ poll }: { poll: Poll }) {
  const t = useTranslations('polls');
  const locale = useLocale();
  const api = useApi();
  const client = useQueryClient();
  const { status } = useSession();
  const [selected, setSelected] = useState<string[]>([]);
  const answer = useMutation({
    mutationFn: () => api.me.polls.answer(poll.id, selected),
    onSettled: () => client.invalidateQueries({ queryKey: KEY }),
  });
  const closesAt = formatDateTime(poll.closesAt, locale) ?? '';
  const open = poll.phase === 'open';
  const titleId = `sondagem-${poll.id}`;
  const single = poll.maxChoices === 1;

  function toggle(id: string, checked: boolean) {
    if (single) return setSelected([id]);
    setSelected(checked ? [...selected, id] : selected.filter((s) => s !== id));
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    if (selected.length > 0) answer.mutate();
  }

  /** O que a sondagem mostra a quem lê (resultados, aviso ou formulário). */
  function renderBody() {
    if (poll.results) {
      return <Results poll={poll} />;
    }
    if (!open) {
      return null;
    }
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
    if (poll.me?.participated) {
      return (
        <p className="text-body-sm text-fg">
          {t('answered')} {t('resultsLater', { date: closesAt })}
        </p>
      );
    }
    if (poll.me && !poll.me.eligible) {
      return (
        <p className="flex flex-wrap gap-x-2 text-body-sm text-fg">
          {t('membersNote')}
          <button
            type="button"
            className="text-link underline underline-offset-2"
            onClick={() => void openExternal(`${config.webUrl}/participar/membro`)}
          >
            {t('becomeMember')}
          </button>
        </p>
      );
    }
    return (
      <form onSubmit={submit} className="flex flex-col gap-4">
        <fieldset aria-describedby={`${titleId}-ajuda`} className="flex flex-col gap-2">
          <legend className="sr-only">{poll.question}</legend>
          <p id={`${titleId}-ajuda`} className="text-body-sm text-fg-muted">
            {single ? t('chooseOne') : t('chooseUpTo', { count: poll.maxChoices })}
          </p>
          {poll.options.map((o) => {
            const checked = selected.includes(o.id);
            return (
              <label
                key={o.id}
                className={cn(
                  'flex min-h-11 cursor-pointer items-center gap-3 rounded-md border px-3 py-2 text-body text-fg',
                  checked ? 'border-brand bg-brand/5' : 'border-line',
                )}
              >
                <input
                  type={single ? 'radio' : 'checkbox'}
                  name={`opcao-${poll.id}`}
                  value={o.id}
                  checked={checked}
                  disabled={!checked && !single && selected.length >= poll.maxChoices}
                  onChange={(e) => toggle(o.id, e.target.checked)}
                  className="size-5 shrink-0 accent-brand"
                />
                {o.label}
              </label>
            );
          })}
        </fieldset>
        <div>
          <Button type="submit" size="sm" disabled={selected.length === 0 || answer.isPending}>
            {answer.isPending ? t('submitting') : t('submit')}
          </Button>
        </div>
      </form>
    );
  }

  return (
    <article
      aria-labelledby={titleId}
      className="flex flex-col gap-4 rounded-xl bg-card p-6 shadow-sm"
    >
      <header className="flex flex-col gap-2">
        {poll.audience === 'members' && (
          <p className="inline-flex w-fit items-center gap-1.5 rounded-full bg-link/10 px-3 py-1 text-caption text-link">
            <Lock aria-hidden className="size-3.5" />
            {t('membersOnly')}
          </p>
        )}
        <h2 id={titleId} className="font-heading text-h5 text-fg">
          {poll.question}
        </h2>
        {poll.description && (
          <p className="text-body whitespace-pre-line text-fg-muted">{poll.description}</p>
        )}
        <p className="flex flex-wrap gap-x-4 text-caption text-fg-muted">
          <span>
            {open ? t('openUntil', { date: closesAt }) : t('closedOn', { date: closesAt })}
          </span>
          <span>{t('participants', { count: poll.participants })}</span>
        </p>
      </header>
      {answer.isSuccess && <FormMessage tone="success">{t('thanks')}</FormMessage>}
      {answer.isError && <FormMessage tone="error">{t(refusalKey(answer.error))}</FormMessage>}
      {renderBody()}
      <p className="text-caption text-fg-muted">{t('indicative')}</p>
    </article>
  );
}

/**
 * Rota /sondagens (entrega 2.6c): abertas ou fechadas; responder exige sessão e ligação
 * (o desktop ainda não tem fila offline: sem rede, diz-se que não foi enviada). Só com a
 * flag `polls`.
 */
export function PollsPage() {
  const t = useTranslations('polls');
  const ts = useTranslations('states');
  const flags = useFlags();
  const enabled = useFlag('polls');
  const api = useApi();
  const { status } = useSession();
  const [phase, setPhase] = useState<Phase>('open');
  const list = useQuery({
    queryKey: [...KEY, phase, status],
    queryFn: () => api.polls.list({ phase, limit: 50 }),
    enabled,
  });

  if (flags.isPending) return <LoadingState label={ts('loading')} className="m-8" />;
  if (!enabled) return <EmptyState message={t('empty.open')} className="m-8" />;

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6 p-8">
      <div className="flex flex-col gap-2">
        <h1 className="font-heading text-h3 text-fg">{t('title')}</h1>
        <p className="text-body-sm text-fg-muted">{t('intro')}</p>
        <p className="text-caption text-fg-muted">{t('privacy')}</p>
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
            {t(`phases.${p}`)}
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
          {list.data.data.map((poll) => (
            <li key={poll.id}>
              <PollCard poll={poll} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
