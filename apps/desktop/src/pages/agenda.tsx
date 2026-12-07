import { ApiClientError, eventCalendarUrl } from '@republica/api-client';
import { formatEventDay, formatEventWhen } from '@republica/localization/format';
import { Button, cn, EmptyState, FormMessage, LoadingState } from '@republica/ui';
import { slugSchema, type AgendaEvent } from '@republica/validation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from '@tanstack/react-router';
import { CalendarPlus, ExternalLink, MapPin, Video } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useLocale, useTranslations } from 'use-intl';
import { LoadError } from '@/components/content';
import { CopyLinkButton } from '@/components/copy-link';
import { useApi } from '@/lib/api';
import { config } from '@/lib/config';
import { openExternal } from '@/lib/external';
import { useFlag, useFlags } from '@/lib/flags';
import { useSession } from '@/lib/session';

/** Agenda no computador (entrega 2.9c), com a mesma API da web. */
const KEY = ['agenda'] as const;
type View3 = 'upcoming' | 'mine' | 'past';
const REFUSALS = ['full', 'closed', 'ended', 'cancelled', 'members_only'];

/** Só ligações https abrem (a API já o garante; aqui não se confia em mais nada). */
const httpsUrl = (url: string | null) => (url && /^https:\/\//i.test(url) ? url : null);

/** Só com a flag `events`: enquanto carrega, o estado de carregamento; sem ela, o aviso. */
function AgendaGate({ children }: { children: ReactNode }) {
  const t = useTranslations();
  const flags = useFlags();
  const enabled = useFlag('events');
  if (flags.isPending) return <LoadingState label={t('states.loading')} className="m-8" />;
  if (!enabled) return <EmptyState message={t('agenda.empty.upcoming')} className="m-8" />;
  return <>{children}</>;
}

function Chips({ event }: { event: AgendaEvent }) {
  const t = useTranslations('agenda');
  const chips = [
    event.status === 'cancelled' && { key: 'cancelled', className: 'bg-negative/10 text-negative' },
    event.me?.registered && { key: 'registered', className: 'bg-positive/10 text-positive' },
    event.registration === 'full' &&
      !event.me?.registered && { key: 'full', className: 'bg-caution/10 text-caution' },
    event.audience === 'members' && { key: 'membersOnly', className: 'bg-link/10 text-link' },
  ].filter((c): c is { key: string; className: string } => Boolean(c));
  if (chips.length === 0) return null;
  return (
    <span className="flex flex-wrap gap-2">
      {chips.map((c) => (
        <span key={c.key} className={cn('rounded-full px-3 py-1 text-caption', c.className)}>
          {t(c.key)}
        </span>
      ))}
    </span>
  );
}

function EventItem({ event }: { event: AgendaEvent }) {
  const t = useTranslations('agenda');
  const locale = useLocale();
  const { day, month } = formatEventDay(event.startsAt, locale, event.timeZone);
  const Icon = event.format === 'online' ? Video : MapPin;
  const place =
    event.format === 'online'
      ? t('format.online')
      : [event.venue, event.municipality?.name].filter(Boolean).join(' · ');
  return (
    <article
      aria-labelledby={`evento-${event.id}`}
      className="flex gap-4 rounded-xl bg-card p-6 shadow-sm"
    >
      <span
        aria-hidden
        className="flex size-16 shrink-0 flex-col items-center justify-center rounded-lg bg-link/10 text-link"
      >
        <span className="font-heading text-h4 leading-none">{day}</span>
        <span className="text-caption uppercase">{month}</span>
      </span>
      <div className="flex min-w-0 flex-col gap-1">
        <h2 id={`evento-${event.id}`} className="font-heading text-h5 text-fg">
          <Link to="/agenda/$slug" params={{ slug: event.slug }} className="hover:underline">
            {event.title}
          </Link>
        </h2>
        <p className="text-body-sm text-fg">
          {formatEventWhen(event.startsAt, event.endsAt, locale, event.timeZone)}
        </p>
        <p className="inline-flex items-center gap-1 text-caption text-fg-muted">
          <Icon aria-hidden className="size-3.5 shrink-0" />
          {place}
        </p>
        <Chips event={event} />
      </div>
    </article>
  );
}

/** Rota /agenda (2.9c): os próximos, os meus e os passados. Só com a flag `events`. */
export function AgendaPage() {
  const t = useTranslations('agenda');
  const ts = useTranslations('states');
  const api = useApi();
  const { status } = useSession();
  const [view, setView] = useState<View3>('upcoming');
  const list = useQuery({
    queryKey: [...KEY, view, status],
    queryFn: () =>
      view === 'mine'
        ? api.me.events.list({ when: 'upcoming', limit: 50 })
        : api.events.list({ when: view === 'past' ? 'past' : 'upcoming', limit: 50 }),
    enabled: view !== 'mine' || status === 'signedIn',
  });

  return (
    <AgendaGate>
      <div className="mx-auto flex max-w-3xl flex-col gap-6 p-8">
        <div className="flex flex-col gap-2">
          <h1 className="font-heading text-h3 text-fg">{t('title')}</h1>
          <p className="text-body-sm text-fg-muted">{t('intro')}</p>
        </div>
        <div role="group" aria-label={t('tabs.label')} className="flex flex-wrap gap-2">
          {(['upcoming', 'mine', 'past'] as const).map((v) => (
            <button
              key={v}
              type="button"
              aria-pressed={v === view}
              onClick={() => setView(v)}
              className={cn(
                'inline-flex min-h-11 items-center rounded-full border px-4 text-body-sm font-semibold',
                v === view ? 'border-brand bg-brand text-on-brand' : 'border-line text-fg',
              )}
            >
              {t(`tabs.${v}`)}
            </button>
          ))}
        </div>
        {view === 'mine' && status !== 'signedIn' ? (
          <div className="flex flex-col items-start gap-3">
            <p className="text-body text-fg">{t('signInMine')}</p>
            <Link to="/entrar" className="font-semibold text-link underline">
              {t('signIn')}
            </Link>
          </div>
        ) : list.isPending ? (
          <LoadingState label={ts('loading')} />
        ) : list.isError ? (
          <LoadError error={list.error} onRetry={() => void list.refetch()} />
        ) : list.data.data.length === 0 ? (
          <EmptyState
            message={
              view === 'mine'
                ? t('emptyMine')
                : t(view === 'past' ? 'empty.past' : 'empty.upcoming')
            }
          />
        ) : (
          <ul className="flex flex-col gap-4">
            {list.data.data.map((e) => (
              <li key={e.id}>
                <EventItem event={e} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </AgendaGate>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-caption text-fg-muted">{label}</dt>
      <dd className="text-body-sm font-semibold text-fg">{children}</dd>
    </div>
  );
}

/** O evento carregado: detalhes, inscrição e "adicionar ao calendário". */
function EventView({ event: initial }: { event: AgendaEvent }) {
  const t = useTranslations('agenda');
  const locale = useLocale();
  const api = useApi();
  const client = useQueryClient();
  const [event, setEvent] = useState(initial);
  const [done, setDone] = useState<'ok' | 'cancelled' | null>(null);
  const registration = useMutation({
    mutationFn: (register: boolean) =>
      register ? api.me.events.register(event.id) : api.me.events.unregister(event.id),
    onSuccess: (r) => {
      setDone(r.registered ? 'ok' : 'cancelled');
      setEvent((e) => ({
        ...e,
        registered: r.registeredCount,
        spotsLeft: r.spotsLeft,
        ...(e.me && { me: { ...e.me, registered: r.registered } }),
      }));
      // Só as listas: o evento aberto já está atualizado (e não perde a mensagem).
      void client.invalidateQueries({
        queryKey: KEY,
        predicate: (q) => q.queryKey[1] !== 'event',
      });
    },
  });
  const failure = registration.error;
  const failureKey =
    failure instanceof ApiClientError && failure.code !== 'NETWORK_ERROR'
      ? (REFUSALS.find((r) => failure.details[0]?.issue === r) ?? 'unavailable')
      : null;
  const stream = httpsUrl(event.streamUrl);
  const place = [event.venue, event.address, event.municipality?.name].filter(Boolean).join(', ');
  const live = event.status === 'published' && event.registration !== 'ended';

  let action: ReactNode;
  if (event.status === 'cancelled') {
    action = (
      <div className="flex flex-col gap-1">
        <p className="text-body font-semibold text-fg">{t('registration.cancelledTitle')}</p>
        {event.cancelReason && (
          <p className="text-body-sm text-fg-muted">
            {t('registration.cancelledReason', { reason: event.cancelReason })}
          </p>
        )}
      </div>
    );
  } else if (event.registration === 'ended') {
    action = <p className="text-body-sm text-fg">{t('registration.ended')}</p>;
  } else if (event.me === null) {
    action = (
      <div className="flex flex-col items-start gap-2">
        <p className="text-body-sm text-fg">{t('signInRegister')}</p>
        <Link to="/entrar" className="font-semibold text-link underline">
          {t('signIn')}
        </Link>
      </div>
    );
  } else if (event.me.registered) {
    action = (
      <div className="flex flex-col items-start gap-3">
        <p className="text-body-sm font-semibold text-positive">{t('registration.youAreIn')}</p>
        <Button
          type="button"
          variant="ghost"
          loading={registration.isPending}
          onClick={() => registration.mutate(false)}
        >
          {t('registration.unregister')}
        </Button>
      </div>
    );
  } else if (!event.me.eligible) {
    action = <p className="text-body-sm text-fg">{t('errors.members_only')}</p>;
  } else if (event.registration === 'open') {
    action = (
      <Button
        type="button"
        loading={registration.isPending}
        onClick={() => registration.mutate(true)}
      >
        {t('registration.register')}
      </Button>
    );
  } else {
    action = (
      <p className="text-body-sm text-fg">
        {event.registration === 'full' ? t('registration.full') : t('registration.closed')}
      </p>
    );
  }

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6 p-8">
      <div className="flex flex-col gap-2">
        <h1 className="font-editorial text-h2 text-fg">{event.title}</h1>
        {event.summary && <p className="text-body text-fg-muted">{event.summary}</p>}
        <Chips event={event} />
        <CopyLinkButton target={{ kind: 'event', slug: event.slug }} />
      </div>

      <section
        aria-labelledby="sec-inscricao"
        className="flex flex-col gap-3 rounded-xl bg-card p-6 shadow-sm"
      >
        <h2 id="sec-inscricao" className="font-heading text-h5 text-fg">
          {t('registration.title')}
        </h2>
        {action}
        {done && (
          <FormMessage tone="success">
            {done === 'ok' ? t('registration.done') : t('registration.removed')}
          </FormMessage>
        )}
        {registration.isError && (
          <FormMessage tone="error">
            {failureKey ? t(`errors.${failureKey}`) : t('offlineRegister')}
          </FormMessage>
        )}
        {live && (
          <button
            type="button"
            onClick={() => void openExternal(eventCalendarUrl(config.apiUrl, event.slug))}
            className="inline-flex min-h-11 items-center gap-2 self-start text-body-sm font-semibold text-link underline underline-offset-2"
          >
            <CalendarPlus aria-hidden className="size-4" />
            {t('registration.addToCalendar')}
          </button>
        )}
        <p className="text-caption text-fg-muted">{t('registration.privacy')}</p>
      </section>

      <section
        aria-labelledby="sec-detalhes"
        className="flex flex-col gap-3 rounded-xl bg-card p-6 shadow-sm"
      >
        <h2 id="sec-detalhes" className="font-heading text-h5 text-fg">
          {t('facts.title')}
        </h2>
        <dl className="grid gap-3 sm:grid-cols-2">
          <Fact label={t('facts.when')}>
            {formatEventWhen(event.startsAt, event.endsAt, locale, event.timeZone)}
          </Fact>
          <Fact label={t('facts.format')}>{t(`format.${event.format}`)}</Fact>
          {place && <Fact label={t('facts.where')}>{place}</Fact>}
          {stream && (
            <Fact label={t('facts.stream')}>
              <button
                type="button"
                onClick={() => void openExternal(stream)}
                className="inline-flex items-center gap-1 text-link underline underline-offset-2"
              >
                {t('facts.streamLink')}
                <ExternalLink aria-hidden className="size-3.5" />
              </button>
            </Fact>
          )}
          <Fact label={t('facts.places')}>
            {event.capacity === null
              ? t('facts.unlimited')
              : t('spots', { count: event.spotsLeft ?? 0 })}
          </Fact>
          <Fact label={t('facts.audience')}>
            {event.audience === 'members' ? t('facts.members') : t('facts.everyone')}
          </Fact>
        </dl>
        <p className="text-caption text-fg-muted">
          {t('registeredCount', { count: event.registered })}
        </p>
      </section>

      {event.description && (
        <p className="text-body whitespace-pre-line text-fg">{event.description}</p>
      )}
    </div>
  );
}

/** Rota /agenda/$slug (2.9c). O slug é validado antes de qualquer pedido. */
export function EventPage() {
  const t = useTranslations();
  const { slug } = useParams({ from: '/agenda/$slug' });
  const valid = slugSchema.safeParse(slug);
  const api = useApi();
  const { status } = useSession();
  const query = useQuery({
    queryKey: [...KEY, 'event', slug, status],
    queryFn: () => api.events.get(valid.data ?? ''),
    enabled: valid.success,
  });
  const notFound =
    !valid.success || (query.error instanceof ApiClientError && query.error.status === 404);

  return (
    <AgendaGate>
      {notFound ? (
        <EmptyState message={t('agenda.notFound')} className="m-8" />
      ) : query.isPending ? (
        <LoadingState label={t('states.loading')} className="m-8" />
      ) : query.isError ? (
        <div className="m-8">
          <LoadError error={query.error} onRetry={() => void query.refetch()} />
        </div>
      ) : (
        <EventView key={query.dataUpdatedAt} event={query.data} />
      )}
    </AgendaGate>
  );
}
