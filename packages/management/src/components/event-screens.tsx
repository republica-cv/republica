import { formatDateTime, formatEventWhen } from '@republica/localization/format';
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
  EVENT_CANCEL_REASON_MAX,
  EVENT_STATUSES,
  type AdminEvent,
  type EventAttendee,
  type EventStatus,
  type Territory,
} from '@republica/validation';
import { ExternalLink, Plus } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import type { EditorAction } from '../form';
import { Pagination } from './content-list';
import { EventForm } from './event-form';
import { EventStatusBadge } from './event-status';
import { HiddenFields } from './hidden-fields';
import type { ParticipationOwner } from './poll-form';
import { BackLink, Panel, ParticipationBadges } from './poll-screens';

/**
 * Os ecrãs de gestão dos eventos (entregas 2.9b e 3B.8b), iguais no painel da plataforma e no
 * de cada organização. Cada painel carrega os dados com a sua API e passa o caminho dos
 * eventos nele (`base`), as suas Server Actions e os campos escondidos que elas precisam
 * (`hidden`, ex.: a organização). A API volta a verificar cada pedido.
 */

const LOCALE = 'pt-PT';
const fieldClass =
  'rounded-md border border-line bg-canvas px-3 py-2 text-body-sm text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring';

export const isEventStatus = (v: string | undefined): v is EventStatus =>
  (EVENT_STATUSES as readonly string[]).includes(v ?? '');

async function Registered({ event }: { event: AdminEvent }) {
  const t = await getTranslations('admin.events');
  return (
    <span>
      {event.capacity === null
        ? t('registered', { count: event.registered })
        : t('registeredOf', { count: event.registered, capacity: event.capacity })}
    </span>
  );
}

/** Lista dos eventos: rascunhos, publicados e cancelados, mais recentes primeiro. */
export async function EventListScreen({
  base,
  allowed,
  page,
  status,
  cursor,
  done,
  error,
}: {
  base: string;
  allowed: boolean;
  page: { data: AdminEvent[]; nextCursor: string | null } | null;
  status: EventStatus | undefined;
  cursor: string | undefined;
  done: string | undefined;
  error: string | undefined;
}) {
  const t = await getTranslations('admin.events');
  const te = await getTranslations('admin.editor.errors');
  return (
    <div className="flex max-w-4xl flex-col gap-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="font-editorial text-h2 text-fg">{t('title')}</h1>
          <p className="text-body text-fg-muted">{t('intro')}</p>
        </div>
        {allowed && (
          <Link href={`${base}/novo`} className={buttonVariants({ size: 'sm' })}>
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
              {([undefined, ...EVENT_STATUSES] as const).map((s) => (
                <li key={s ?? 'all'}>
                  <Link
                    href={s ? `${base}?estado=${s}` : base}
                    aria-current={s === status ? 'page' : undefined}
                    className={cn(
                      'inline-flex min-h-11 items-center rounded-full border px-4 text-body-sm font-semibold',
                      s === status
                        ? 'border-transparent bg-fg text-canvas'
                        : 'border-line text-fg hover:bg-canvas-subtle',
                    )}
                  >
                    {t(`filters.${s ?? 'all'}`)}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <Card className="px-5">
            {!page ? (
              <ErrorState message={t('error')} />
            ) : page.data.length === 0 ? (
              <EmptyState message={t('empty')} />
            ) : (
              <ul aria-label={t(`filters.${status ?? 'all'}`)} className="divide-y divide-line">
                {page.data.map((event) => (
                  <li key={event.id} className="flex flex-col gap-2 py-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <EventStatusBadge status={event.status} />
                      <ParticipationBadges
                        audience={event.audience}
                        visibility={event.visibility}
                        namespace="admin.events"
                      />
                    </div>
                    <h2 className="font-heading text-h6 text-fg">
                      <Link href={`${base}/${event.id}`} className="hover:underline">
                        {event.title}
                      </Link>
                    </h2>
                    <p className="flex flex-wrap gap-x-4 text-caption text-fg-muted">
                      <span>
                        {formatEventWhen(event.startsAt, event.endsAt, LOCALE, event.timeZone)}
                      </span>
                      <Registered event={event} />
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          {page && (
            <Pagination
              path={base}
              filters={{ estado: status }}
              cursor={cursor}
              nextCursor={page.nextCursor}
            />
          )}
        </>
      )}
    </div>
  );
}

/** Criar um evento (rascunho). */
export async function EventNewScreen({
  base,
  allowed,
  owner,
  action,
  territory,
  hidden,
}: {
  base: string;
  allowed: boolean;
  owner: ParticipationOwner;
  action: EditorAction;
  territory: Territory;
  hidden?: Record<string, string> | undefined;
}) {
  const t = await getTranslations('admin.events');
  const te = await getTranslations('admin.editor');
  return (
    <div className="flex max-w-3xl flex-col gap-5">
      <BackLink href={base} label={te('back')} />
      <h1 className="font-editorial text-h2 text-fg">{t('new')}</h1>
      {allowed ? (
        <EventForm
          event={null}
          territory={territory}
          action={action}
          owner={owner}
          hidden={hidden}
        />
      ) : (
        <ErrorState message={te('errors.forbidden')} />
      )}
    </div>
  );
}

/** Botão de uma ação sobre o evento (publicar, apagar), sem JavaScript. */
function Command({
  id,
  command,
  label,
  variant,
  action,
  hidden,
}: {
  id: string;
  command: 'publish' | 'delete';
  label: string;
  variant: 'primary' | 'secondary';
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

/**
 * Um evento no painel: editar (rascunho ou publicado), publicar, apagar o rascunho, cancelar
 * com motivo (avisa quem se inscreveu) e ver quem se inscreveu (a pedido: ver a lista fica
 * na auditoria). Sem permissão (`event` null): o aviso.
 */
export async function EventDetailScreen({
  base,
  event,
  owner,
  done,
  error,
  updateAction,
  commandAction,
  territory,
  attendees,
  showAttendees,
  siteUrl,
  hidden,
  writable = true,
}: {
  base: string;
  event: AdminEvent | null;
  owner: ParticipationOwner;
  done: string | undefined;
  error: string | undefined;
  updateAction: EditorAction;
  commandAction: (form: FormData) => Promise<void>;
  territory: Territory;
  /** Quem se inscreveu (só quando se pediu; null: a API não respondeu). */
  attendees: { data: EventAttendee[] } | null;
  showAttendees: boolean;
  /** A página do evento no site (publicado ou cancelado). */
  siteUrl: string;
  hidden?: Record<string, string> | undefined;
  /** Organização suspensa ou arquivada: só leitura. */
  writable?: boolean;
}) {
  const t = await getTranslations('admin.events');
  const te = await getTranslations('admin.editor');
  const back = <BackLink href={base} label={te('back')} />;
  if (!event) {
    return (
      <div className="flex max-w-3xl flex-col gap-5">
        {back}
        <h1 className="font-editorial text-h2 text-fg">{t('title')}</h1>
        <ErrorState message={te('errors.forbidden')} />
      </div>
    );
  }
  const errorText = !error
    ? null
    : t.has(`errors.${error}`)
      ? t(`errors.${error}`)
      : te.has(`errors.${error}`)
        ? te(`errors.${error}`)
        : te('errors.unavailable');
  const ended = new Date(event.endsAt) <= new Date();

  return (
    <div className="flex max-w-6xl flex-col gap-5">
      {back}
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <EventStatusBadge status={event.status} />
          <ParticipationBadges
            audience={event.audience}
            visibility={event.visibility}
            namespace="admin.events"
          />
        </div>
        <h1 className="font-editorial text-h2 text-fg">{event.title}</h1>
        <p className="flex flex-wrap gap-x-4 text-body-sm text-fg-muted">
          <span>{formatEventWhen(event.startsAt, event.endsAt, LOCALE, event.timeZone)}</span>
          <Registered event={event} />
        </p>
        {event.status !== 'draft' && (
          <a
            href={siteUrl}
            className="inline-flex min-h-11 items-center gap-1 self-start text-body-sm font-semibold text-link hover:underline"
          >
            {t('viewOnSite')}
            <ExternalLink aria-hidden className="size-4" />
          </a>
        )}
      </div>
      {done && t.has(`done.${done}`) && (
        <FormMessage tone="success">{t(`done.${done}`)}</FormMessage>
      )}
      {errorText && <FormMessage tone="error">{errorText}</FormMessage>}

      <div className="grid gap-6 desktop:grid-cols-[1fr_20rem] desktop:items-start">
        <div className="order-2 min-w-0 desktop:order-1">
          {event.status === 'cancelled' ? (
            <Panel id="sec-cancelado" title={t('cancelledTitle')}>
              <p className="text-body text-fg">{event.cancelReason}</p>
              <p className="text-caption text-fg-muted">
                {t('cancelledOn', { date: formatDateTime(event.cancelledAt, LOCALE) ?? '' })}
              </p>
            </Panel>
          ) : writable ? (
            <EventForm
              event={event}
              territory={territory}
              action={updateAction}
              owner={owner}
              hidden={hidden}
            />
          ) : (
            <p className="text-body-sm text-fg-muted">{te('errors.readOnly')}</p>
          )}
        </div>
        <div className="order-1 flex flex-col gap-6 desktop:order-2">
          {writable && event.status === 'draft' && (
            <Panel id="sec-publicar" title={t('publish')}>
              <p className="text-body-sm text-fg-muted">{t('publishHint')}</p>
              <Command
                id={event.id}
                command="publish"
                label={t('publish')}
                variant="primary"
                action={commandAction}
                hidden={hidden}
              />
              <Command
                id={event.id}
                command="delete"
                label={t('delete')}
                variant="secondary"
                action={commandAction}
                hidden={hidden}
              />
            </Panel>
          )}
          {writable && event.status === 'published' && !ended && (
            <Panel id="sec-cancelar" title={t('cancel')}>
              <p className="text-body-sm text-fg-muted">{t('cancelHint')}</p>
              <form action={commandAction} className="flex flex-col gap-2">
                <HiddenFields fields={hidden} />
                <input type="hidden" name="id" value={event.id} />
                <input type="hidden" name="command" value="cancel" />
                <label htmlFor="motivo" className="text-body-sm font-semibold text-fg">
                  {t('cancelReason')}
                </label>
                <textarea
                  id="motivo"
                  name="reason"
                  rows={3}
                  minLength={3}
                  maxLength={EVENT_CANCEL_REASON_MAX}
                  required
                  className={fieldClass}
                />
                <Button type="submit" size="sm" variant="destructive">
                  {t('cancelConfirm')}
                </Button>
              </form>
            </Panel>
          )}
          {event.status !== 'draft' && (
            <Panel id="sec-inscritos" title={t('attendees')}>
              {!showAttendees ? (
                <>
                  <p className="text-body-sm text-fg-muted">{t('attendeesHint')}</p>
                  <Link
                    href={`${base}/${event.id}?inscritos=1#sec-inscritos`}
                    className="inline-flex min-h-11 items-center text-body-sm font-semibold text-link hover:underline"
                  >
                    {t('showAttendees')}
                  </Link>
                </>
              ) : !attendees ? (
                <ErrorState message={te('errors.unavailable')} />
              ) : attendees.data.length === 0 ? (
                <p className="text-body-sm text-fg-muted">{t('noAttendees')}</p>
              ) : (
                <ol className="flex list-decimal flex-col gap-1 pl-5 text-body-sm text-fg">
                  {attendees.data.map((a, i) => (
                    <li key={`${a.registeredAt}-${i}`}>
                      {a.displayName ?? t('noName')}{' '}
                      <span className="text-fg-muted">
                        ({formatDateTime(a.registeredAt, LOCALE)})
                      </span>
                    </li>
                  ))}
                </ol>
              )}
            </Panel>
          )}
        </div>
      </div>
    </div>
  );
}
