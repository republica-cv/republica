import { ApiClientError, eventCalendarUrl } from '@republica/api-client';
import { shareUrl } from '@republica/deep-links';
import { formatDateTime, formatEventWhen, formatNumber } from '@republica/localization/format';
import { Card, ErrorState, FormMessage, SubmitButton } from '@republica/ui';
import { slugSchema, type AgendaEvent } from '@republica/validation';
import { CalendarPlus, ExternalLink } from 'lucide-react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { cache, type ReactNode } from 'react';
import { EventChips } from '@/components/agenda/items';
import { PageHeader, PageShell } from '@/components/content/page-header';
import { ShareButton } from '@/components/content/share-button';
import { ClientMessages } from '@/i18n/client-messages';
import { Link } from '@/i18n/navigation';
import { registrationAction } from '@/lib/agenda/actions';
import { eventPath } from '@/lib/agenda/paths';
import { signInPath } from '@/lib/auth/paths';
import { authedApi } from '@/lib/auth/server';
import { config } from '@/lib/config';
import { getFlags, isFlagOn } from '@/lib/flags';
import { agendaPath } from '@/lib/agenda/paths';
import { organizationPath, ORGANIZATIONS_PATH } from '@/lib/organizations/paths';
import { pageAlternates, searchParam } from '@/lib/seo';
import { sectionPath } from '@republica/deep-links';

/** O evento (uma vez por pedido); null se não existe ou é rascunho. */
const loadEvent = cache(
  async (locale: string, slug: string): Promise<AgendaEvent | null | 'error'> => {
    if (!slugSchema.safeParse(slug).success) return null;
    try {
      return await (await authedApi(locale)).events.get(slug);
    } catch (e) {
      return e instanceof ApiClientError && e.status === 404 ? null : 'error';
    }
  },
);

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/agora/eventos/[slug]'>): Promise<Metadata> {
  const { locale, slug } = await params;
  const event = await loadEvent(locale, slug);
  const t = await getTranslations({ locale, namespace: 'agenda' });
  if (!event || event === 'error') return { title: t('title') };
  return {
    title: event.title,
    ...(event.summary && { description: event.summary }),
    alternates: pageAlternates(eventPath(slug), locale, { translations: false }),
  };
}

const ERRORS = ['full', 'closed', 'ended', 'cancelled', 'members_only', 'unavailable'];

/** Só ligações https abrem (a API já o garante; aqui não se confia em mais nada). */
const httpsUrl = (url: string | null) => (url && /^https:\/\//i.test(url) ? url : null);

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-caption text-fg-muted">{label}</dt>
      <dd className="text-body-sm font-semibold text-fg">{children}</dd>
    </div>
  );
}

/**
 * Um evento da agenda (entrega 2.9b): quando, onde, lugares, inscrição (sem JavaScript) e
 * "adicionar ao calendário". Cancelado mostra o motivo. Sem cache (estado pessoal). É a
 * ligação que se partilha (3B.8a): os da plataforma e os de cada organização, com o caminho
 * a passar pela organização dona.
 */
export default async function EventPage({
  params,
  searchParams,
}: PageProps<'/[locale]/agora/eventos/[slug]'>) {
  const { locale, slug } = await params;
  setRequestLocale(locale);
  if (!isFlagOn(await getFlags(locale), 'events')) notFound();
  const event = await loadEvent(locale, slug);
  if (!event) notFound();
  const t = await getTranslations('agenda');
  const to = await getTranslations('organizations');
  const query = await searchParams;
  // Os de uma organização: o caminho passa pela página dela.
  const owner = event !== 'error' ? event.organization : null;
  const crumbs = owner
    ? [
        { label: to('title'), href: ORGANIZATIONS_PATH },
        { label: owner.name, href: organizationPath(owner.slug) },
        { label: t('title'), href: agendaPath(owner.slug) },
      ]
    : [{ label: t('title'), href: agendaPath() }];

  if (event === 'error') {
    return (
      <PageShell>
        <PageHeader title={t('title')} crumbs={crumbs} />
        <ErrorState message={t('error')} />
      </PageShell>
    );
  }

  const done = searchParam(query, 'inscricao');
  const error = searchParam(query, 'erro');
  const stream = httpsUrl(event.streamUrl);
  const place = [event.venue, event.address, event.municipality?.name].filter(Boolean).join(', ');
  const live = event.status === 'published' && event.registration !== 'ended';
  const registration = (op: 'register' | 'unregister', label: string, pending: string) => (
    <form action={registrationAction}>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="eventId" value={event.id} />
      <input type="hidden" name="slug" value={event.slug} />
      <input type="hidden" name="op" value={op} />
      <SubmitButton
        label={label}
        pending={pending}
        variant={op === 'register' ? 'primary' : 'ghost'}
      />
    </form>
  );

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
      <p className="text-body-sm text-fg">
        {t.rich('registration.signIn', {
          link: (chunks) => (
            <Link
              href={signInPath(eventPath(event.slug))}
              className="font-semibold text-link underline underline-offset-2"
            >
              {chunks}
            </Link>
          ),
        })}
      </p>
    );
  } else if (event.me.registered) {
    action = (
      <div className="flex flex-col items-start gap-3">
        <p className="text-body-sm font-semibold text-positive">{t('registration.youAreIn')}</p>
        {registration('unregister', t('registration.unregister'), t('registration.unregistering'))}
      </div>
    );
  } else if (!event.me.eligible) {
    action = (
      <p className="flex flex-wrap gap-x-2 text-body-sm text-fg">
        {event.organization && event.audience !== 'everyone'
          ? t(`registration.audienceNote.${event.audience}`, {
              organization: event.organization.name,
            })
          : t('registration.membersOnlyNote')}
        <Link
          href={sectionPath('membership', event.organization?.slug)}
          className="font-semibold text-link underline underline-offset-2"
        >
          {t('registration.joinOrganization')}
        </Link>
      </p>
    );
  } else if (event.registration === 'open') {
    action = registration('register', t('registration.register'), t('registration.registering'));
  } else {
    action = (
      <p className="text-body-sm text-fg">
        {event.registration === 'full' ? t('registration.full') : t('registration.closed')}
      </p>
    );
  }

  return (
    <PageShell>
      <PageHeader
        title={event.title}
        {...(event.summary && { intro: event.summary })}
        crumbs={[...crumbs, { label: event.title }]}
      >
        <EventChips event={event} />
        {event.organization && (
          <p className="text-body-sm text-fg">
            <Link
              href={organizationPath(event.organization.slug)}
              className="text-link underline underline-offset-2"
            >
              {t('from', { organization: event.organization.name })}
            </Link>
          </p>
        )}
        <ClientMessages namespaces={['share']}>
          <ShareButton
            url={shareUrl(config.siteUrl, { kind: 'event', slug: event.slug })}
            title={event.title}
          />
        </ClientMessages>
      </PageHeader>

      {done === 'ok' && <FormMessage tone="success">{t('registration.done')}</FormMessage>}
      {done === 'cancelada' && (
        <FormMessage tone="success">{t('registration.removed')}</FormMessage>
      )}
      {error && (
        <FormMessage tone="error">
          {t(`errors.${ERRORS.includes(error) ? error : 'unavailable'}`)}
        </FormMessage>
      )}

      <div className="grid gap-6 desktop:grid-cols-3">
        <div className="flex flex-col gap-6 desktop:col-span-2">
          <Card className="p-5">
            <section aria-labelledby="sec-detalhes" className="flex flex-col gap-3">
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
                    <a
                      href={stream}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-link underline underline-offset-2"
                    >
                      {t('facts.streamLink')}
                      <ExternalLink aria-hidden className="size-3.5" />
                    </a>
                  </Fact>
                )}
                <Fact label={t('facts.places')}>
                  {event.capacity === null
                    ? t('facts.unlimited')
                    : `${t('spots', { count: event.spotsLeft ?? 0 })} (${formatNumber(event.capacity, locale)})`}
                </Fact>
                <Fact label={t('facts.audience')}>{t(`facts.${event.audience}`)}</Fact>
                {event.registrationClosesAt && (
                  <Fact label={t('facts.registrationUntil')}>
                    {formatDateTime(event.registrationClosesAt, locale)}
                  </Fact>
                )}
              </dl>
              <p className="text-caption text-fg-muted">
                {t('registeredCount', { count: event.registered })}
              </p>
            </section>
          </Card>
          {event.description && (
            <p className="whitespace-pre-line text-body text-fg">{event.description}</p>
          )}
        </div>

        <aside className="flex flex-col gap-6">
          <Card className="p-5">
            <section id="inscricao" aria-labelledby="sec-inscricao" className="flex flex-col gap-3">
              <h2 id="sec-inscricao" className="font-heading text-h5 text-fg">
                {t('registration.title')}
              </h2>
              {action}
              {live && (
                <div className="flex flex-col gap-1 border-t border-line pt-3">
                  <a
                    href={eventCalendarUrl(config.publicApiUrl, event.slug)}
                    className="inline-flex min-h-11 items-center gap-2 text-body-sm font-semibold text-link underline underline-offset-2"
                  >
                    <CalendarPlus aria-hidden className="size-4" />
                    {t('registration.addToCalendar')}
                  </a>
                  <p className="text-caption text-fg-muted">
                    {t('registration.addToCalendarHint')}
                  </p>
                </div>
              )}
              <p className="text-caption text-fg-muted">{t('registration.privacy')}</p>
            </section>
          </Card>
        </aside>
      </div>
    </PageShell>
  );
}
