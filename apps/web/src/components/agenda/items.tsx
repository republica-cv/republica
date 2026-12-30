import { formatEventDay, formatEventWhen } from '@republica/localization/format';
import type { AgendaEvent } from '@republica/validation';
import { cn } from '@republica/ui';
import { MapPin, Video } from 'lucide-react';
import { getLocale, getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { webPath } from '@republica/deep-links';

/** Selo com o dia e o mês (no fuso do evento). */
export function DateBadge({ event, locale }: { event: AgendaEvent; locale: string }) {
  const { day, month } = formatEventDay(event.startsAt, locale, event.timeZone);
  return (
    <span
      aria-hidden
      className="flex size-16 shrink-0 flex-col items-center justify-center rounded-lg bg-link/10 text-link"
    >
      <span className="font-heading text-h4 leading-none">{day}</span>
      <span className="text-caption uppercase">{month}</span>
    </span>
  );
}

/** Onde: o local e o concelho, ou "Online". */
export async function placeOf(event: AgendaEvent) {
  const t = await getTranslations('agenda');
  if (event.format === 'online') return t('format.online');
  return [event.venue, event.municipality?.name].filter(Boolean).join(' · ');
}

/** Etiquetas de estado (texto, nunca só a cor). */
export async function EventChips({ event }: { event: AgendaEvent }) {
  const t = await getTranslations('agenda');
  const chips = [
    event.status === 'cancelled' && { key: 'cancelled', className: 'bg-negative/10 text-negative' },
    event.me?.registered && { key: 'registered', className: 'bg-positive/10 text-positive' },
    event.registration === 'full' &&
      !event.me?.registered && { key: 'full', className: 'bg-caution/10 text-caution' },
    event.audience !== 'everyone' && {
      key: `audienceBadge.${event.audience}`,
      className: 'bg-link/10 text-link',
    },
    event.visibility === 'internal' && { key: 'internalBadge', className: 'bg-fg/5 text-fg' },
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

/** Um evento numa lista: data, título, quando, onde e estado. */
export async function EventItem({
  event,
  headingLevel = 3,
}: {
  event: AgendaEvent;
  headingLevel?: 2 | 3;
}) {
  const locale = await getLocale();
  const Heading = headingLevel === 2 ? 'h2' : 'h3';
  const Icon = event.format === 'online' ? Video : MapPin;
  return (
    <article className="flex gap-4">
      <DateBadge event={event} locale={locale} />
      <div className="flex min-w-0 flex-col gap-1">
        <Heading className="font-heading text-h6 text-fg">
          <Link href={webPath({ kind: 'event', slug: event.slug })} className="hover:underline">
            {event.title}
          </Link>
        </Heading>
        <p className="text-body-sm text-fg">
          {formatEventWhen(event.startsAt, event.endsAt, locale, event.timeZone)}
        </p>
        <p className="inline-flex items-center gap-1 text-caption text-fg-muted">
          <Icon aria-hidden className="size-3.5 shrink-0" />
          {await placeOf(event)}
        </p>
        {event.summary && (
          <p className="line-clamp-2 text-body-sm text-fg-muted">{event.summary}</p>
        )}
        <EventChips event={event} />
      </div>
    </article>
  );
}
