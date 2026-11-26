import { formatDate } from '@republica/localization/format';
import type { MatchReasons, Opportunity } from '@republica/validation';
import { MapPin, Wifi } from 'lucide-react';
import { getLocale, getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { opportunityPath } from '@/lib/volunteering/paths';

/** Onde: o concelho, "À distância" ou "Nacional". */
export async function placeOf(o: Opportunity) {
  const t = await getTranslations('volunteering.place');
  const parts = [
    o.municipality?.name ?? (o.remote ? null : t('national')),
    o.remote && t('remote'),
  ];
  return parts.filter(Boolean).join(' · ');
}

/** Quando: as datas, se houver. */
export async function datesOf(o: Opportunity) {
  const t = await getTranslations('volunteering.opportunities');
  const locale = await getLocale();
  const from = formatDate(o.startsOn && `${o.startsOn}T12:00:00Z`, locale);
  const to = formatDate(o.endsOn && `${o.endsOn}T12:00:00Z`, locale);
  if (from && to) return t('dates', { from, to });
  return from ? t('from', { from }) : null;
}

/** Uma oportunidade numa lista: título, áreas, onde e estado da minha candidatura. */
export async function OpportunityItem({
  opportunity: o,
  reasons,
  headingLevel = 3,
}: {
  opportunity: Opportunity;
  /** Numa sugestão: porque combina. */
  reasons?: MatchReasons;
  headingLevel?: 2 | 3;
}) {
  const t = await getTranslations('volunteering');
  const Heading = headingLevel === 2 ? 'h2' : 'h3';
  const Icon = o.remote && !o.municipality ? Wifi : MapPin;
  const why = reasons && [
    ...reasons.areas.map((a) => t(`areas.${a}`)),
    ...reasons.skills,
    ...reasons.availability.map((a) => t(`availability.${a}`)),
    ...(reasons.place ? [t(`place.${reasons.place}`)] : []),
  ];
  return (
    <article className="flex flex-col gap-2">
      <Heading className="font-heading text-h6 text-fg">
        <Link href={opportunityPath(o.slug)} className="hover:underline">
          {o.title}
        </Link>
      </Heading>
      <p className="flex flex-wrap gap-2">
        {o.areas.map((a) => (
          <span key={a} className="rounded-full bg-link/10 px-3 py-1 text-caption text-link">
            {t(`areas.${a}`)}
          </span>
        ))}
        {o.me?.status && (
          <span className="rounded-full bg-positive/10 px-3 py-1 text-caption text-positive">
            {t(`applications.status.${o.me.status}`)}
          </span>
        )}
        {o.status === 'closed' && (
          <span className="rounded-full bg-fg/8 px-3 py-1 text-caption text-fg-muted">
            {t('opportunities.closed')}
          </span>
        )}
      </p>
      <p className="inline-flex items-center gap-1 text-caption text-fg-muted">
        <Icon aria-hidden className="size-3.5 shrink-0" />
        {await placeOf(o)}
      </p>
      {why && why.length > 0 && (
        <p className="text-body-sm text-fg">{t('matches.why', { reasons: why.join(', ') })}</p>
      )}
    </article>
  );
}
