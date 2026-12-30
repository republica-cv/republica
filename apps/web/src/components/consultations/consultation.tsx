import { formatDateTime, formatNumber, formatPercent } from '@republica/localization/format';
import { buttonVariants, Card, cn, FormMessage, SubmitButton } from '@republica/ui';
import type {
  Consultation,
  ConsultationOutcome,
  ConsultationQuestion,
} from '@republica/validation';
import { Lock, MapPin } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { signInPath } from '@/lib/auth/paths';
import { answerConsultationAction } from '@/lib/consultations/actions';
import { consultationsPath, territoryName } from '@/lib/consultations/present';
import { organizationPath, sectionPath, webPath } from '@republica/deep-links';

/** Âmbito e público: "Nacional", "Membros do concelho de Praia"… */
async function Audience({ c }: { c: Consultation }) {
  const t = await getTranslations('consultations');
  const scope = t(`scope.${c.scope}`, { name: territoryName(c) });
  return (
    <p className="flex flex-wrap gap-2">
      {c.scope !== 'national' && (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-link/10 px-3 py-1 text-caption text-link">
          <MapPin aria-hidden className="size-3.5" />
          {scope}
        </span>
      )}
      {c.scope === 'national' && c.audience !== 'everyone' && (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-link/10 px-3 py-1 text-caption text-link">
          <Lock aria-hidden className="size-3.5" />
          {t(`audienceBadge.${c.audience}`)}
        </span>
      )}
      {c.visibility === 'internal' && (
        <span className="inline-flex items-center rounded-full bg-fg/5 px-3 py-1 text-caption text-fg">
          {t('internalBadge')}
        </span>
      )}
    </p>
  );
}

async function Meta({ c, locale }: { c: Consultation; locale: string }) {
  const t = await getTranslations('consultations');
  const date = formatDateTime(c.closesAt, locale) ?? '';
  return (
    <p className="flex flex-wrap gap-x-4 gap-y-1 text-caption text-fg-muted">
      <time dateTime={c.closesAt}>
        {c.phase === 'open' ? t('openUntil', { date }) : t('closedOn', { date })}
      </time>
      <span>{t('participants', { count: c.participants })}</span>
      <span>{t('questionsCount', { count: c.questions.length })}</span>
    </p>
  );
}

/** Cartão de uma consulta na lista (o questionário abre na página da consulta). */
export async function ConsultationSummary({ c, locale }: { c: Consultation; locale: string }) {
  const t = await getTranslations('consultations');
  const titleId = `consulta-${c.id}`;
  const action =
    c.phase === 'open' && !c.me?.participated
      ? t('open')
      : c.results
        ? t('seeResults')
        : t('details');
  return (
    <article aria-labelledby={titleId}>
      <Card className="flex flex-col gap-3 p-5">
        <Audience c={c} />
        <h2 id={titleId} className="font-heading text-h5 text-fg">
          <Link href={consultationsPath({ id: c.id })} className="hover:underline">
            {c.title}
          </Link>
        </h2>
        {c.proposal && (
          <p className="text-body-sm text-fg-muted">
            {t('onProposal', { title: c.proposal.title })}
          </p>
        )}
        <Meta c={c} locale={locale} />
        <div>
          <Link
            href={consultationsPath({ id: c.id })}
            className={buttonVariants({ variant: 'secondary', size: 'sm' })}
          >
            {action}
            <span className="sr-only">: {c.title}</span>
          </Link>
        </div>
        <p className="text-caption text-fg-muted">{t('indicative')}</p>
      </Card>
    </article>
  );
}

async function Results({ c, locale }: { c: Consultation; locale: string }) {
  const t = await getTranslations('consultations');
  const byQuestion = new Map(c.results?.map((r) => [r.questionId, r]));
  if (c.participants === 0) return <p className="text-body text-fg-muted">{t('noParticipants')}</p>;
  return (
    <ol className="flex flex-col gap-6">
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
          <li key={q.id} className="flex flex-col gap-3">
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
                        <span className="font-semibold text-fg">
                          {row.label}
                          {q.kind === 'scale' && row.label === '1' && q.scaleMinLabel
                            ? ` (${q.scaleMinLabel})`
                            : q.kind === 'scale' && row.label === '5' && q.scaleMaxLabel
                              ? ` (${q.scaleMaxLabel})`
                              : ''}
                        </span>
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
            {q.kind === 'scale' && r?.average !== null && r?.average !== undefined && (
              <p className="text-body-sm text-fg">
                {t('average', { value: formatNumber(r.average, locale) })}
              </p>
            )}
            {q.kind === 'multiple_choice' && (
              <p className="text-caption text-fg-muted">
                {t('multipleNote', { count: q.maxChoices })}
              </p>
            )}
          </li>
        );
      })}
    </ol>
  );
}

const fieldClass =
  'rounded-md border border-line bg-canvas px-3 py-2 text-body text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring';

/** Uma pergunta do questionário (fieldset com a legenda, ajuda e erro anunciados). */
async function Question({
  q,
  index,
  error,
}: {
  q: ConsultationQuestion;
  index: number;
  error: string | undefined;
}) {
  const t = await getTranslations('consultations');
  const base = `pergunta-${q.id}`;
  const hint =
    q.kind === 'single_choice'
      ? t('chooseOne')
      : q.kind === 'multiple_choice'
        ? t('chooseUpTo', { count: q.maxChoices })
        : q.kind === 'scale'
          ? t('scaleHint')
          : t('textHint');
  const describedBy = [`${base}-ajuda`, error && `${base}-erro`].filter(Boolean).join(' ');
  const legend = (
    <legend className="font-heading text-h6 text-fg">
      {index + 1}. {q.prompt}
      {!q.required && <span className="font-normal text-fg-muted"> {t('optional')}</span>}
    </legend>
  );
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
          {index + 1}. {q.prompt}
          {!q.required && <span className="font-normal text-fg-muted"> {t('optional')}</span>}
        </label>
        {help}
        <textarea
          id={base}
          name={`t:${q.id}`}
          rows={4}
          maxLength={1000}
          required={q.required}
          aria-describedby={describedBy}
          aria-invalid={error ? true : undefined}
          className={fieldClass}
        />
      </div>
    );
  }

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
  const type = q.kind === 'multiple_choice' ? 'checkbox' : 'radio';
  const name = q.kind === 'scale' ? `v:${q.id}` : `o:${q.id}`;
  return (
    <fieldset
      aria-describedby={describedBy}
      aria-invalid={error ? true : undefined}
      className="flex flex-col gap-2"
    >
      {legend}
      {help}
      <div className={cn('flex gap-2', q.kind === 'scale' ? 'flex-wrap' : 'flex-col')}>
        {items.map((item, i) => (
          <label
            key={item.value}
            className="flex min-h-11 cursor-pointer items-center gap-3 rounded-md border border-line px-3 py-2 text-body text-fg has-[:checked]:border-brand has-[:checked]:bg-brand/5"
          >
            <input
              type={type}
              name={name}
              value={item.value}
              // Rádio obrigatório: o navegador pede uma escolha (sem JavaScript).
              required={type === 'radio' && q.required && i === 0}
              className="size-5 shrink-0 accent-brand"
            />
            {item.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/**
 * Uma consulta (entrega 2.7b): conforme a situação de quem lê, o questionário, o aviso
 * (já respondeu, só membros, outro território, entrar) ou os resultados. Mostra sempre
 * que o resultado é indicativo.
 */
export async function ConsultationView({
  c,
  locale,
  outcome,
}: {
  c: Consultation;
  locale: string;
  outcome: ConsultationOutcome;
}) {
  const t = await getTranslations('consultations');
  const closesAt = formatDateTime(c.closesAt, locale) ?? '';
  const open = c.phase === 'open';
  const path = consultationsPath({ id: c.id });

  let body: React.ReactNode;
  if (c.results) {
    body = (
      <section aria-labelledby="resultados" className="flex flex-col gap-4">
        <h2 id="resultados" className="font-heading text-h4 text-fg">
          {t('results')}
        </h2>
        <Results c={c} locale={locale} />
        {c.me?.participated && open && <p className="text-body-sm text-fg">{t('answered')}</p>}
      </section>
    );
  } else if (!open) {
    body = null;
  } else if (!c.me) {
    body = (
      <div>
        <Link href={signInPath(path)} className={buttonVariants({ variant: 'secondary' })}>
          {t('signIn')}
        </Link>
      </div>
    );
  } else if (c.me.participated) {
    body = (
      <p className="text-body text-fg">
        {t('answered')} {t('resultsLater', { date: closesAt })}
      </p>
    );
  } else if (!c.me.eligible) {
    body = (
      <p className="flex flex-wrap gap-x-2 text-body text-fg">
        {c.me.reason === 'out_of_scope'
          ? t('outOfScope')
          : c.organization && c.audience !== 'everyone'
            ? t(`audienceNote.${c.audience}`, { organization: c.organization.name })
            : t('membersNote')}
        {c.me.reason === 'members_only' && (
          <Link
            href={sectionPath('membership', c.organization?.slug)}
            className="text-link underline underline-offset-2"
          >
            {c.organization ? t('joinOrganization') : t('becomeMember')}
          </Link>
        )}
      </p>
    );
  } else {
    body = (
      <form action={answerConsultationAction} className="flex flex-col gap-6">
        <input type="hidden" name="locale" value={locale} />
        <input type="hidden" name="consultationId" value={c.id} />
        <ol className="flex flex-col gap-6">
          {c.questions.map((q, i) => {
            const issue = outcome.questions[q.id];
            return (
              <li key={q.id}>
                <Question q={q} index={i} error={issue ? t(`errors.${issue}`) : undefined} />
              </li>
            );
          })}
        </ol>
        <div>
          <SubmitButton label={t('submit')} pending={t('submitting')} />
        </div>
      </form>
    );
  }

  return (
    <div id="consulta" className="flex scroll-mt-24 flex-col gap-6">
      <div className="flex flex-col gap-3">
        <Audience c={c} />
        <h1 className="font-editorial text-h2 text-fg">{c.title}</h1>
        {c.organization && (
          <p className="text-body-sm text-fg">
            <Link
              href={organizationPath(c.organization.slug)}
              className="text-link underline underline-offset-2"
            >
              {t('from', { organization: c.organization.name })}
            </Link>
          </p>
        )}
        {c.proposal && (
          <p className="text-body text-fg">
            <Link
              href={webPath({ kind: 'proposal', slug: c.proposal.slug })}
              className="text-link underline underline-offset-2"
            >
              {t('onProposal', { title: c.proposal.title })}
            </Link>
          </p>
        )}
        {c.description && (
          <p className="max-w-3xl text-body whitespace-pre-line text-fg-muted">{c.description}</p>
        )}
        <Meta c={c} locale={locale} />
      </div>
      {outcome.answered && <FormMessage tone="success">{t('thanks')}</FormMessage>}
      {outcome.error && <FormMessage tone="error">{t(`errors.${outcome.error}`)}</FormMessage>}
      <Card className="flex flex-col gap-4 p-5">{body}</Card>
      <p className="text-caption text-fg-muted">{t('indicative')}</p>
      <p className="max-w-3xl text-body-sm text-fg-muted">{t('privacy')}</p>
    </div>
  );
}
