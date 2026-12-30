import { formatDateTime, formatPercent } from '@republica/localization/format';
import {
  Button,
  buttonVariants,
  Card,
  cn,
  EmptyState,
  ErrorState,
  FormMessage,
} from '@republica/ui';
import {
  ADMIN_POLL_PHASES,
  type AdminPoll,
  type PollAudience,
  type PollVisibility,
} from '@republica/validation';
import { ArrowLeft, Plus } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import type { ReactNode } from 'react';
import type { EditorAction } from '../form';
import { Pagination } from './content-list';
import { HiddenFields } from './hidden-fields';
import { PollForm, type ParticipationOwner } from './poll-form';
import { PollPhaseBadge } from './poll-phase';

/**
 * Os ecrãs de gestão das sondagens (entregas 2.6b e 3B.7b), iguais no painel da plataforma e
 * no de cada organização. Cada painel carrega os dados com a sua API e passa o caminho das
 * sondagens nele (`base`), as suas Server Actions e os campos escondidos que elas precisam
 * (`hidden`, ex.: a organização). A API volta a verificar cada pedido.
 */

const LOCALE = 'pt-PT';
type Phase = AdminPoll['phase'];
export const isPollPhase = (v: string | undefined): v is Phase =>
  (ADMIN_POLL_PHASES as readonly string[]).includes(v ?? '');

export function BackLink({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      className="inline-flex min-h-11 items-center gap-1 self-start text-body-sm font-semibold text-link hover:underline"
    >
      <ArrowLeft aria-hidden className="size-4" />
      {label}
    </Link>
  );
}

/** Quem responde (se não for qualquer conta) e se é interna. */
export async function ParticipationBadges({
  audience,
  visibility,
  extra,
  namespace = 'admin.polls',
}: {
  audience: PollAudience;
  visibility: PollVisibility;
  extra?: string | undefined;
  /** Os textos (as sondagens e as consultas são femininas; os eventos, masculinos). */
  namespace?: 'admin.polls' | 'admin.events';
}) {
  const t = await getTranslations(namespace);
  const badges = [
    audience !== 'everyone' ? t(`audience.${audience}`) : null,
    visibility === 'internal' ? t('badges.internal') : null,
    extra ?? null,
  ].filter((b): b is string => b !== null);
  return badges.map((label) => (
    <span key={label} className="rounded-full bg-link/10 px-3 py-1 text-caption text-link">
      {label}
    </span>
  ));
}

export function Panel({ id, title, children }: { id: string; title: string; children: ReactNode }) {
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

/** Botão de uma ação (publicar, fechar, apagar), sem JavaScript. */
export function Command({
  id,
  command,
  label,
  variant,
  action,
  hidden,
}: {
  id: string;
  command: 'publish' | 'close' | 'delete';
  label: string;
  variant: 'primary' | 'secondary' | 'destructive';
  action: (form: FormData) => Promise<void>;
  hidden?: Record<string, string> | undefined;
}) {
  return (
    <form action={action}>
      <HiddenFields fields={hidden} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="command" value={command} />
      <Button type="submit" size="sm" variant={variant} className="w-full">
        {label}
      </Button>
    </form>
  );
}

/** Filtro por fase (todas, rascunhos, abertas, fechadas). */
export async function PhaseFilter({
  base,
  phase,
  label,
}: {
  base: string;
  phase: Phase | undefined;
  label: string;
}) {
  const t = await getTranslations('admin.polls');
  return (
    <nav aria-label={label}>
      <ul className="flex flex-wrap gap-2">
        {([undefined, ...ADMIN_POLL_PHASES] as const).map((p) => (
          <li key={p ?? 'all'}>
            <Link
              href={p ? `${base}?fase=${p}` : base}
              aria-current={p === phase ? 'page' : undefined}
              className={cn(
                'inline-flex min-h-11 items-center rounded-full border px-4 text-body-sm font-semibold',
                p === phase
                  ? 'border-transparent bg-fg text-canvas'
                  : 'border-line text-fg hover:bg-canvas-subtle',
              )}
            >
              {t(`phases.${p ?? 'all'}`)}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** Data de fecho conforme a fase (um rascunho pode não a ter ainda). */
async function closingText(item: { closesAt: string | null; phase: Phase }) {
  const t = await getTranslations('admin.polls');
  const date = formatDateTime(item.closesAt, LOCALE);
  if (!date) return t('noClosesAt');
  return item.phase === 'closed' ? t('closedOn', { date }) : t('closesOn', { date });
}

/** Lista das sondagens: rascunhos, abertas e fechadas, mais recentes primeiro. */
export async function PollListScreen({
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
  page: { data: AdminPoll[]; nextCursor: string | null } | null;
  phase: Phase | undefined;
  cursor: string | undefined;
  done: string | undefined;
  error: string | undefined;
}) {
  const t = await getTranslations('admin.polls');
  const tp = await getTranslations('polls');
  const te = await getTranslations('admin.editor.errors');
  const closing = await Promise.all((page?.data ?? []).map((poll) => closingText(poll)));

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
              <EmptyState message={t('empty')} />
            ) : (
              <ul aria-label={t(`phases.${phase ?? 'all'}`)} className="divide-y divide-line">
                {page.data.map((poll, i) => (
                  <li key={poll.id} className="flex flex-col gap-2 py-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <PollPhaseBadge phase={poll.phase} />
                      <ParticipationBadges audience={poll.audience} visibility={poll.visibility} />
                    </div>
                    <h2 className="font-heading text-h6 text-fg">
                      <Link href={`${base}/${poll.id}`} className="hover:underline">
                        {poll.question}
                      </Link>
                    </h2>
                    <p className="flex flex-wrap gap-x-4 text-caption text-fg-muted">
                      <span>{closing[i]}</span>
                      {poll.phase !== 'draft' && (
                        <span>{tp('participants', { count: poll.participants })}</span>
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

/** Criar uma sondagem (rascunho). */
export async function PollNewScreen({
  base,
  allowed,
  owner,
  action,
  hidden,
}: {
  base: string;
  allowed: boolean;
  owner: ParticipationOwner;
  action: EditorAction;
  hidden?: Record<string, string> | undefined;
}) {
  const t = await getTranslations('admin.polls');
  const te = await getTranslations('admin.editor');
  return (
    <div className="flex max-w-3xl flex-col gap-5">
      <BackLink href={base} label={te('back')} />
      <h1 className="font-editorial text-h2 text-fg">{t('new')}</h1>
      {allowed ? (
        <PollForm poll={null} action={action} owner={owner} hidden={hidden} />
      ) : (
        <ErrorState message={te('errors.forbidden')} />
      )}
    </div>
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
        <dt className="font-semibold text-fg">{t('fields.visibility')}</dt>
        <dd className="text-fg-muted">{t(`visibility.${poll.visibility}`)}</dd>
        <dt className="font-semibold text-fg">{t('fields.resultsVisibility')}</dt>
        <dd className="text-fg-muted">{t(`resultsVisibility.${poll.resultsVisibility}`)}</dd>
        <dt className="font-semibold text-fg">{t('fields.maxChoices')}</dt>
        <dd className="text-fg-muted">{poll.maxChoices}</dd>
      </dl>
      <p className="text-caption text-fg-muted">{t('locked')}</p>
    </Panel>
  );
}

/** Texto do erro de uma ação (o da sondagem, o do editor ou o genérico). */
export async function commandErrorText(error: string | undefined, namespace: string) {
  if (!error) return null;
  const t = await getTranslations(namespace);
  const te = await getTranslations('admin.editor');
  if (t.has(`errors.${error}`)) return t(`errors.${error}`);
  if (error === 'already_published') return t('errors.locked');
  return te.has(`errors.${error}`) ? te(`errors.${error}`) : te('errors.unavailable');
}

/**
 * Uma sondagem no painel. Rascunho: editar, publicar ou apagar. Publicada: só leitura, com
 * "fechar agora" enquanto está aberta e os resultados depois de fechar. Sem permissão
 * (`poll` null): o aviso.
 */
export async function PollDetailScreen({
  base,
  poll,
  owner,
  done,
  error,
  updateAction,
  commandAction,
  hidden,
  writable = true,
}: {
  base: string;
  poll: AdminPoll | null;
  owner: ParticipationOwner;
  done: string | undefined;
  error: string | undefined;
  updateAction: EditorAction;
  commandAction: (form: FormData) => Promise<void>;
  hidden?: Record<string, string> | undefined;
  /** Organização suspensa ou arquivada: só leitura. */
  writable?: boolean;
}) {
  const t = await getTranslations('admin.polls');
  const tp = await getTranslations('polls');
  const te = await getTranslations('admin.editor');
  const back = <BackLink href={base} label={te('back')} />;
  if (!poll) {
    return (
      <div className="flex max-w-3xl flex-col gap-5">
        {back}
        <h1 className="font-editorial text-h2 text-fg">{t('title')}</h1>
        <ErrorState message={te('errors.forbidden')} />
      </div>
    );
  }
  const errorText = await commandErrorText(error, 'admin.polls');
  const closing = await closingText(poll);
  const editable = writable && poll.phase === 'draft';

  return (
    <div className="flex max-w-6xl flex-col gap-5">
      {back}
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <PollPhaseBadge phase={poll.phase} />
          <ParticipationBadges audience={poll.audience} visibility={poll.visibility} />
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
          {editable ? (
            <PollForm poll={poll} action={updateAction} owner={owner} hidden={hidden} />
          ) : (
            <Summary poll={poll} />
          )}
        </div>
        {writable && (
          <div className="order-1 flex flex-col gap-6 desktop:order-2">
            {poll.phase === 'draft' && (
              <Panel id="sec-publicar" title={t('publish')}>
                <p className="text-body-sm text-fg-muted">{t('publishHint')}</p>
                <Command
                  id={poll.id}
                  command="publish"
                  label={t('publish')}
                  variant="primary"
                  action={commandAction}
                  hidden={hidden}
                />
                <Command
                  id={poll.id}
                  command="delete"
                  label={t('delete')}
                  variant="secondary"
                  action={commandAction}
                  hidden={hidden}
                />
              </Panel>
            )}
            {poll.phase === 'open' && (
              <Panel id="sec-fechar" title={t('close')}>
                <p className="text-body-sm text-fg-muted">{t('closeHint')}</p>
                <Command
                  id={poll.id}
                  command="close"
                  label={t('close')}
                  variant="destructive"
                  action={commandAction}
                  hidden={hidden}
                />
              </Panel>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
