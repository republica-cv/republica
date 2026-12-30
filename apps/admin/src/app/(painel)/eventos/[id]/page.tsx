import { formatDateTime, formatEventWhen } from '@republica/localization/format';
import { Button, ErrorState, FormMessage } from '@republica/ui';
import { EVENT_CANCEL_REASON_MAX } from '@republica/validation';
import { ArrowLeft, ExternalLink } from 'lucide-react';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { EventForm } from '@republica/management/components/event-form';
import { EventStatusBadge } from '@republica/management/components/event-status';
import { canSee } from '@/lib/access';
import { authedApi, getMe } from '@/lib/auth/server';
import { loadOr404, loadTerritory } from '@/lib/cms/load';
import { config } from '@/lib/config';
import { eventCommandAction } from '@/lib/events/actions';
import { updateEventAction } from '@/lib/events/actions';
import { webPath } from '@republica/deep-links';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.events');
  return { title: t('title') };
}

const LOCALE = 'pt-PT';
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;
const fieldClass =
  'rounded-md border border-line bg-canvas px-3 py-2 text-body-sm text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring';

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

/** Botão de uma ação sobre o evento (publicar, apagar), sem JavaScript. */
function Command({
  id,
  command,
  label,
  variant,
}: {
  id: string;
  command: 'publish' | 'delete';
  label: string;
  variant: 'primary' | 'secondary';
}) {
  return (
    <form action={eventCommandAction}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="command" value={command} />
      <Button type="submit" size="sm" variant={variant} className="w-full">
        {label}
      </Button>
    </form>
  );
}

/**
 * Um evento no painel (entrega 2.9b): editar (rascunho ou publicado), publicar, apagar o
 * rascunho, cancelar com motivo (avisa quem se inscreveu) e ver quem se inscreveu (a pedido:
 * ver a lista fica na auditoria).
 */
export default async function EventPage({ params, searchParams }: PageProps<'/eventos/[id]'>) {
  const { id } = await params;
  const t = await getTranslations('admin.events');
  const te = await getTranslations('admin.editor');
  const query = await searchParams;
  const me = await getMe();
  const allowed = me !== null && canSee(me.permissions, 'events');
  const back = (
    <Link
      href="/eventos"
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
  const event = await loadOr404(() => api.admin.events.get(id));
  const showAttendees = first(query.inscritos) === '1';
  const attendees = showAttendees
    ? await api.admin.events.attendees(event.id, { limit: 100 }).catch(() => null)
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
  const ended = new Date(event.endsAt) <= new Date();

  return (
    <div className="flex max-w-6xl flex-col gap-5">
      {back}
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <EventStatusBadge status={event.status} />
          {event.audience === 'members' && (
            <span className="rounded-full bg-link/10 px-3 py-1 text-caption text-link">
              {t('audience.members')}
            </span>
          )}
        </div>
        <h1 className="font-editorial text-h2 text-fg">{event.title}</h1>
        <p className="flex flex-wrap gap-x-4 text-body-sm text-fg-muted">
          <span>{formatEventWhen(event.startsAt, event.endsAt, LOCALE, event.timeZone)}</span>
          <span>
            {event.capacity === null
              ? t('registered', { count: event.registered })
              : t('registeredOf', { count: event.registered, capacity: event.capacity })}
          </span>
        </p>
        {event.status !== 'draft' && (
          <a
            href={`${config.webUrl}${webPath({ kind: 'event', slug: event.slug })}`}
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
          ) : (
            <EventForm
              event={event}
              territory={await loadTerritory()}
              action={updateEventAction}
              owner="platform"
            />
          )}
        </div>
        <div className="order-1 flex flex-col gap-6 desktop:order-2">
          {event.status === 'draft' && (
            <Panel id="sec-publicar" title={t('publish')}>
              <p className="text-body-sm text-fg-muted">{t('publishHint')}</p>
              <Command id={event.id} command="publish" label={t('publish')} variant="primary" />
              <Command id={event.id} command="delete" label={t('delete')} variant="secondary" />
            </Panel>
          )}
          {event.status === 'published' && !ended && (
            <Panel id="sec-cancelar" title={t('cancel')}>
              <p className="text-body-sm text-fg-muted">{t('cancelHint')}</p>
              <form action={eventCommandAction} className="flex flex-col gap-2">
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
                    href={`/eventos/${event.id}?inscritos=1#sec-inscritos`}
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
