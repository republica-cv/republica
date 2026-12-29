import { formatDateTime, formatPercent } from '@republica/localization/format';
import { Button, ErrorState, FormMessage } from '@republica/ui';
import type { AdminPoll } from '@republica/validation';
import { ArrowLeft } from 'lucide-react';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { PollForm } from '@republica/management/components/poll-form';
import { PollPhaseBadge } from '@republica/management/components/poll-phase';
import { canSee } from '@/lib/access';
import { authedApi, getMe } from '@/lib/auth/server';
import { loadOr404 } from '@/lib/cms/load';
import { pollCommandAction } from '@/lib/polls/actions';
import { updatePollAction } from '@/lib/polls/actions';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.polls');
  return { title: t('title') };
}

const LOCALE = 'pt-PT';
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;

/** Botão de uma ação sobre a sondagem (publicar, fechar, apagar), sem JavaScript. */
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
    <form action={pollCommandAction}>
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

/** Pergunta, opções e regras de uma sondagem publicada (já não mudam). */
async function Summary({ poll }: { poll: AdminPoll }) {
  const t = await getTranslations('admin.polls');
  const tp = await getTranslations('polls');
  const counts = new Map(poll.results?.options.map((o) => [o.optionId, o.count]));
  return (
    <Panel id="sec-pergunta" title={t('sections.question')}>
      {poll.description && (
        <p className="text-body whitespace-pre-line text-fg-muted">{poll.description}</p>
      )}
      {poll.results ? (
        <>
          <h3 className="font-heading text-h6 text-fg">{tp('results')}</h3>
          <ul className="flex flex-col gap-2">
            {poll.options.map((o) => {
              const count = counts.get(o.id) ?? 0;
              const ratio = poll.participants > 0 ? count / poll.participants : 0;
              return (
                <li key={o.id} className="flex flex-wrap justify-between gap-x-3 text-body-sm">
                  <span className="font-semibold text-fg">{o.label}</span>
                  <span className="text-fg-muted">
                    {tp('result', { count, percent: formatPercent(ratio, LOCALE) })}
                  </span>
                </li>
              );
            })}
          </ul>
          {poll.maxChoices > 1 && (
            <p className="text-caption text-fg-muted">
              {tp('multipleNote', { count: poll.maxChoices })}
            </p>
          )}
        </>
      ) : (
        <>
          <ul className="flex list-disc flex-col gap-1 pl-5 text-body-sm text-fg">
            {poll.options.map((o) => (
              <li key={o.id}>{o.label}</li>
            ))}
          </ul>
          <p className="text-body-sm text-fg-muted">{t('resultsHidden')}</p>
        </>
      )}
      <dl className="grid gap-x-4 gap-y-1 text-body-sm sm:grid-cols-[auto_1fr]">
        <dt className="font-semibold text-fg">{t('fields.audience')}</dt>
        <dd className="text-fg-muted">{t(`audience.${poll.audience}`)}</dd>
        <dt className="font-semibold text-fg">{t('fields.resultsVisibility')}</dt>
        <dd className="text-fg-muted">{t(`resultsVisibility.${poll.resultsVisibility}`)}</dd>
        <dt className="font-semibold text-fg">{t('fields.maxChoices')}</dt>
        <dd className="text-fg-muted">{poll.maxChoices}</dd>
      </dl>
      <p className="text-caption text-fg-muted">{t('locked')}</p>
    </Panel>
  );
}

/**
 * Uma sondagem no painel (entrega 2.6b). Rascunho: editar, publicar ou apagar. Publicada:
 * só leitura, com "fechar agora" enquanto está aberta e os resultados depois de fechar.
 */
export default async function PollPage({ params, searchParams }: PageProps<'/sondagens/[id]'>) {
  const { id } = await params;
  const t = await getTranslations('admin.polls');
  const tp = await getTranslations('polls');
  const te = await getTranslations('admin.editor');
  const query = await searchParams;
  const me = await getMe();
  const allowed = me !== null && canSee(me.permissions, 'polls');
  const back = (
    <Link
      href="/sondagens"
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
  const poll = await loadOr404(() => api.admin.polls.get(id));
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
  const date = formatDateTime(poll.closesAt, LOCALE);
  const closing = !date
    ? t('noClosesAt')
    : poll.phase === 'closed'
      ? t('closedOn', { date })
      : t('closesOn', { date });

  return (
    <div className="flex max-w-6xl flex-col gap-5">
      {back}
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <PollPhaseBadge phase={poll.phase} />
          {poll.audience === 'members' && (
            <span className="rounded-full bg-link/10 px-3 py-1 text-caption text-link">
              {tp('membersOnly')}
            </span>
          )}
        </div>
        <h1 className="font-editorial text-h2 text-fg">{poll.question}</h1>
        <p className="flex flex-wrap gap-x-4 text-body-sm text-fg-muted">
          <span>{closing}</span>
          {poll.phase !== 'draft' && (
            <span>{tp('participants', { count: poll.participants })}</span>
          )}
        </p>
      </div>
      {done && t.has(`done.${done}`) && (
        <FormMessage tone="success">{t(`done.${done}`)}</FormMessage>
      )}
      {errorText && <FormMessage tone="error">{errorText}</FormMessage>}

      <div className="grid gap-6 desktop:grid-cols-[1fr_20rem] desktop:items-start">
        <div className="order-2 min-w-0 desktop:order-1">
          {poll.phase === 'draft' ? (
            <PollForm poll={poll} action={updatePollAction} owner="platform" />
          ) : (
            <Summary poll={poll} />
          )}
        </div>
        <div className="order-1 flex flex-col gap-6 desktop:order-2">
          {poll.phase === 'draft' && (
            <Panel id="sec-publicar" title={t('publish')}>
              <p className="text-body-sm text-fg-muted">{t('publishHint')}</p>
              <Command id={poll.id} command="publish" label={t('publish')} variant="primary" />
              <Command id={poll.id} command="delete" label={t('delete')} variant="secondary" />
            </Panel>
          )}
          {poll.phase === 'open' && (
            <Panel id="sec-fechar" title={t('close')}>
              <p className="text-body-sm text-fg-muted">{t('closeHint')}</p>
              <Command id={poll.id} command="close" label={t('close')} variant="destructive" />
            </Panel>
          )}
        </div>
      </div>
    </div>
  );
}
