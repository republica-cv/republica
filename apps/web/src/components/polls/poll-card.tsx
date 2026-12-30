import { formatDateTime, formatPercent } from '@republica/localization/format';
import { buttonVariants, Card, cn, FormMessage, SubmitButton } from '@republica/ui';
import type { Poll } from '@republica/validation';
import { Lock } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { signInPath } from '@/lib/auth/paths';
import { answerPollAction } from '@/lib/polls/actions';
import { pollsPath, resultRows, type PollError } from '@/lib/polls/present';
import { organizationPath, sectionPath } from '@republica/deep-links';

/** Resultado da última resposta enviada a esta sondagem (lido do URL). */
export interface PollOutcome {
  answered: boolean;
  error: PollError | null;
}

/**
 * Uma sondagem (nível 2 de voto): pergunta, estado, participação e, conforme a situação
 * de quem lê, o formulário de resposta, o aviso de que já respondeu ou os resultados.
 * Mostra sempre que o resultado é indicativo. Sem contagens decrescentes nem urgência.
 */
export async function PollCard({
  poll,
  locale,
  level = 2,
  outcome,
  fromOrganization,
}: {
  poll: Poll;
  locale: string;
  /** 1 na página da sondagem (a pergunta é o título da página). */
  level?: 1 | 2;
  outcome?: PollOutcome | undefined;
  /** Na lista de uma organização (slug): a resposta volta a essa lista. */
  fromOrganization?: string | undefined;
}) {
  const t = await getTranslations('polls');
  const Title = level === 1 ? 'h1' : 'h2';
  const Sub = level === 1 ? 'h2' : 'h3';
  const titleId = `sondagem-${poll.id}-titulo`;
  const hintId = `sondagem-${poll.id}-ajuda`;
  const closesAt = formatDateTime(poll.closesAt, locale) ?? '';
  const detailPath = pollsPath({ id: poll.id });
  const rows = resultRows(poll);
  const open = poll.phase === 'open';

  return (
    <article id={`sondagem-${poll.id}`} aria-labelledby={titleId} className="scroll-mt-24">
      <Card className="flex flex-col gap-4 p-5">
        <header className="flex flex-col gap-2">
          {(poll.audience !== 'everyone' || poll.visibility === 'internal') && (
            <p className="flex flex-wrap gap-2">
              {poll.audience !== 'everyone' && (
                <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-link/10 px-3 py-1 text-caption text-link">
                  <Lock aria-hidden className="size-3.5" />
                  {t(`audienceBadge.${poll.audience}`)}
                </span>
              )}
              {poll.visibility === 'internal' && (
                <span className="inline-flex w-fit items-center rounded-full bg-fg/5 px-3 py-1 text-caption text-fg">
                  {t('internalBadge')}
                </span>
              )}
            </p>
          )}
          <Title
            id={titleId}
            className={cn(
              'text-fg',
              level === 1 ? 'font-editorial text-h2' : 'font-heading text-h5',
            )}
          >
            {level === 1 ? (
              poll.question
            ) : (
              <Link href={detailPath} className="hover:underline">
                {poll.question}
              </Link>
            )}
          </Title>
          {level === 1 && poll.organization && (
            <p className="text-body-sm text-fg">
              <Link
                href={organizationPath(poll.organization.slug)}
                className="text-link underline underline-offset-2"
              >
                {t('from', { organization: poll.organization.name })}
              </Link>
            </p>
          )}
          {poll.description && (
            <p className="text-body whitespace-pre-line text-fg-muted">{poll.description}</p>
          )}
          <p className="flex flex-wrap gap-x-4 gap-y-1 text-caption text-fg-muted">
            <time dateTime={poll.closesAt}>
              {open ? t('openUntil', { date: closesAt }) : t('closedOn', { date: closesAt })}
            </time>
            <span>{t('participants', { count: poll.participants })}</span>
          </p>
        </header>

        {outcome?.answered && <FormMessage tone="success">{t('thanks')}</FormMessage>}
        {outcome?.error && <FormMessage tone="error">{t(`errors.${outcome.error}`)}</FormMessage>}

        {rows ? (
          <section aria-labelledby={`${titleId}-resultados`} className="flex flex-col gap-3">
            <Sub id={`${titleId}-resultados`} className="font-heading text-h6 text-fg">
              {t('results')}
            </Sub>
            {poll.participants === 0 ? (
              <p className="text-body-sm text-fg-muted">{t('noParticipants')}</p>
            ) : (
              <ul className="flex flex-col gap-3">
                {rows.map((r) => (
                  <li key={r.id} className="flex flex-col gap-1">
                    <p className="flex flex-wrap justify-between gap-x-3 text-body-sm">
                      <span className="font-semibold text-fg">{r.label}</span>
                      <span className="text-fg-muted">
                        {t('result', { count: r.count, percent: formatPercent(r.ratio, locale) })}
                      </span>
                    </p>
                    {/* A barra repete o número (que está no texto): decorativa. */}
                    <div aria-hidden className="h-2 overflow-hidden rounded-full bg-fg/8">
                      <div
                        className="h-full rounded-full bg-brand"
                        style={{ width: `${Math.round(Math.min(r.ratio, 1) * 100)}%` }}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            )}
            {poll.maxChoices > 1 && (
              <p className="text-caption text-fg-muted">
                {t('multipleNote', { count: poll.maxChoices })}
              </p>
            )}
            {poll.me?.participated && open && (
              <p className="text-body-sm text-fg">{t('answered')}</p>
            )}
          </section>
        ) : open && !poll.me ? (
          <div>
            <Link
              href={signInPath(detailPath)}
              className={buttonVariants({ variant: 'secondary', size: 'sm' })}
            >
              {t('signIn')}
            </Link>
          </div>
        ) : open && poll.me?.participated ? (
          <p className="text-body-sm text-fg">
            {t('answered')} {t('resultsLater', { date: closesAt })}
          </p>
        ) : open && poll.me && !poll.me.eligible ? (
          <p className="flex flex-wrap gap-x-2 text-body-sm text-fg">
            {poll.organization && poll.audience !== 'everyone'
              ? t(`audienceNote.${poll.audience}`, { organization: poll.organization.name })
              : t('membersNote')}
            <Link
              href={sectionPath('membership', poll.organization?.slug)}
              className="text-link underline underline-offset-2"
            >
              {poll.organization ? t('joinOrganization') : t('becomeMember')}
            </Link>
          </p>
        ) : open ? (
          <form action={answerPollAction} className="flex flex-col gap-4">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="pollId" value={poll.id} />
            {level === 1 && <input type="hidden" name="detail" value="1" />}
            {level === 2 && fromOrganization && (
              <input type="hidden" name="organization" value={fromOrganization} />
            )}
            <fieldset aria-describedby={hintId} className="flex flex-col gap-2">
              <legend className="sr-only">{poll.question}</legend>
              <p id={hintId} className="text-body-sm text-fg-muted">
                {poll.maxChoices === 1
                  ? t('chooseOne')
                  : t('chooseUpTo', { count: poll.maxChoices })}
              </p>
              {poll.options.map((o) => (
                <label
                  key={o.id}
                  className="flex min-h-11 cursor-pointer items-center gap-3 rounded-md border border-line px-3 py-2 text-body text-fg has-[:checked]:border-brand has-[:checked]:bg-brand/5"
                >
                  <input
                    type={poll.maxChoices === 1 ? 'radio' : 'checkbox'}
                    name="option"
                    value={o.id}
                    className="size-5 shrink-0 accent-brand"
                  />
                  {o.label}
                </label>
              ))}
            </fieldset>
            <div>
              <SubmitButton label={t('submit')} pending={t('submitting')} />
            </div>
          </form>
        ) : null}

        <p className="text-caption text-fg-muted">{t('indicative')}</p>
      </Card>
    </article>
  );
}
