import { ApiClientError } from '@republica/api-client';
import { Button, EmptyState, FormMessage, LoadingState } from '@republica/ui';
import { slugSchema, type MatchReasons, type Opportunity } from '@republica/validation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from '@tanstack/react-router';
import { useState, type FormEvent, type ReactNode } from 'react';
import { useTranslations } from 'use-intl';
import { LoadError } from '@/components/content';
import { CopyLinkButton } from '@/components/copy-link';
import { useApi } from '@/lib/api';
import { config } from '@/lib/config';
import { openExternal } from '@/lib/external';
import { useFlag, useFlags } from '@/lib/flags';
import { useSession } from '@/lib/session';

/** Voluntariado no computador (entrega 2.10c), com a mesma API da web. */
const KEY = ['volunteering'] as const;

/** Só com a flag `volunteering`: enquanto carrega, o estado de carregamento; sem ela, o aviso. */
function VolunteeringGate({ children }: { children: ReactNode }) {
  const t = useTranslations();
  const flags = useFlags();
  const enabled = useFlag('volunteering');
  if (flags.isPending) return <LoadingState label={t('states.loading')} className="m-8" />;
  if (!enabled) {
    return <EmptyState message={t('volunteering.opportunities.empty')} className="m-8" />;
  }
  return <>{children}</>;
}

function usePlace() {
  const t = useTranslations('volunteering.place');
  return (o: Opportunity) =>
    [o.municipality?.name ?? (o.remote ? null : t('national')), o.remote && t('remote')]
      .filter(Boolean)
      .join(' · ');
}

function OpportunityItem({ o, reasons }: { o: Opportunity; reasons?: MatchReasons }) {
  const t = useTranslations('volunteering');
  const place = usePlace();
  const why =
    reasons &&
    [
      ...reasons.areas.map((a) => t(`areas.${a}`)),
      ...reasons.skills,
      ...reasons.availability.map((a) => t(`availability.${a}`)),
      ...(reasons.place ? [t(`place.${reasons.place}`)] : []),
    ].join(', ');
  return (
    <article
      aria-labelledby={`oportunidade-${o.id}`}
      className="flex flex-col gap-2 rounded-xl bg-card p-6 shadow-sm"
    >
      <h3 id={`oportunidade-${o.id}`} className="font-heading text-h5 text-fg">
        <Link to="/voluntariado/$slug" params={{ slug: o.slug }} className="hover:underline">
          {o.title}
        </Link>
      </h3>
      <p className="text-caption text-link">{o.areas.map((a) => t(`areas.${a}`)).join(' · ')}</p>
      <p className="text-caption text-fg-muted">{place(o)}</p>
      {why && <p className="text-body-sm text-fg">{t('matches.why', { reasons: why })}</p>}
      {o.me?.status && (
        <p className="text-caption font-semibold text-positive">
          {t(`applications.status.${o.me.status}`)}
        </p>
      )}
    </article>
  );
}

/**
 * Rota /voluntariado (2.10c): sugestões com o porquê e oportunidades abertas. O perfil
 * regista-se no site.
 */
export function VolunteeringPage() {
  const t = useTranslations('volunteering');
  const ts = useTranslations('states');
  const api = useApi();
  const { status } = useSession();
  const signedIn = status === 'signedIn';
  const list = useQuery({
    queryKey: [...KEY, 'open', status],
    queryFn: () => api.volunteering.list({ limit: 50 }),
  });
  const profile = useQuery({
    queryKey: ['me', 'volunteer'],
    queryFn: () => api.me.volunteer.get(),
    enabled: signedIn,
  });
  const matches = useQuery({
    queryKey: ['me', 'volunteer', 'matches'],
    queryFn: () => api.me.volunteer.matches(),
    enabled: signedIn && Boolean(profile.data?.profile),
  });
  const openWeb = () => void openExternal(`${config.webUrl}/participar/voluntario#perfil`);

  return (
    <VolunteeringGate>
      <div className="mx-auto flex max-w-3xl flex-col gap-6 p-8">
        <div className="flex flex-col gap-2">
          <h1 className="font-heading text-h3 text-fg">{t('title')}</h1>
          <p className="text-body-sm text-fg-muted">{t('intro')}</p>
          <p className="text-caption text-fg-muted">{t('privacy')}</p>
        </div>

        <section aria-labelledby="sugestoes" className="flex flex-col gap-3">
          <h2 id="sugestoes" className="font-heading text-h4 text-fg">
            {t('matches.title')}
          </h2>
          {!signedIn ? (
            <div className="flex flex-col items-start gap-2">
              <p className="text-body text-fg">{t('signInApp')}</p>
              <Link to="/entrar" className="font-semibold text-link underline">
                {t('signIn')}
              </Link>
            </div>
          ) : profile.isPending ? (
            <LoadingState label={ts('loading')} />
          ) : profile.isError ? (
            <LoadError error={profile.error} onRetry={() => void profile.refetch()} />
          ) : !profile.data.profile ? (
            <div className="flex flex-col items-start gap-2">
              <p className="text-body text-fg">{t('createOnWeb')}</p>
              <Button type="button" onClick={openWeb}>
                {t('profile.create')}
              </Button>
            </div>
          ) : matches.isPending ? (
            <LoadingState label={ts('loading')} />
          ) : matches.isError ? (
            <LoadError error={matches.error} onRetry={() => void matches.refetch()} />
          ) : (
            <>
              {matches.data.data.length === 0 ? (
                <EmptyState message={t('matches.empty')} />
              ) : (
                <ul className="flex flex-col gap-4">
                  {matches.data.data.map((m) => (
                    <li key={m.opportunity.id}>
                      <OpportunityItem o={m.opportunity} reasons={m.reasons} />
                    </li>
                  ))}
                </ul>
              )}
              <div>
                <Button type="button" variant="secondary" onClick={openWeb}>
                  {t('editOnWeb')}
                </Button>
              </div>
            </>
          )}
        </section>

        <section aria-labelledby="abertas" className="flex flex-col gap-3">
          <h2 id="abertas" className="font-heading text-h4 text-fg">
            {t('opportunities.title')}
          </h2>
          {list.isPending ? (
            <LoadingState label={ts('loading')} />
          ) : list.isError ? (
            <LoadError error={list.error} onRetry={() => void list.refetch()} />
          ) : list.data.data.length === 0 ? (
            <EmptyState message={t('opportunities.empty')} />
          ) : (
            <ul className="flex flex-col gap-4">
              {list.data.data.map((o) => (
                <li key={o.id}>
                  <OpportunityItem o={o} />
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </VolunteeringGate>
  );
}

/** A oportunidade carregada: detalhes e candidatura com consentimento. */
function OpportunityView({ opportunity: initial }: { opportunity: Opportunity }) {
  const t = useTranslations('volunteering');
  const api = useApi();
  const client = useQueryClient();
  const place = usePlace();
  const [o, setO] = useState(initial);
  const [missingConsent, setMissingConsent] = useState(false);
  const [done, setDone] = useState<'ok' | 'withdrawn' | null>(null);
  const application = useMutation({
    mutationFn: async (input: { apply: boolean; message?: string }) => {
      if (input.apply) {
        await api.me.volunteer.apply({
          opportunityId: o.id,
          consent: true,
          ...(input.message && { message: input.message }),
        });
      } else {
        await api.me.volunteer.withdraw(o.id);
      }
      return input.apply;
    },
    onSuccess: (apply) => {
      setDone(apply ? 'ok' : 'withdrawn');
      setO((x) => ({ ...x, ...(x.me && { me: { status: apply ? 'pending' : null } }) }));
      void client.invalidateQueries({ queryKey: ['me', 'volunteer'] });
      void client.invalidateQueries({
        queryKey: KEY,
        predicate: (q) => q.queryKey[1] !== 'opportunity',
      });
    },
  });
  const failure = application.error;
  const failureText =
    failure instanceof ApiClientError && failure.code === 'NETWORK_ERROR'
      ? t('offlineApply')
      : failure instanceof ApiClientError &&
          ['closed', 'already_applied'].includes(failure.details[0]?.issue ?? '')
        ? t(`errors.${failure.details[0]?.issue ?? 'unavailable'}`)
        : t('errors.unavailable');

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    if (data.get('consent') !== 'on') return setMissingConsent(true);
    setMissingConsent(false);
    const message = String(data.get('message') ?? '').trim();
    application.mutate({ apply: true, ...(message && { message }) });
  }

  let action: ReactNode;
  if (o.me === null) {
    action = (
      <div className="flex flex-col items-start gap-2">
        <p className="text-body-sm text-fg">{t('signInApp')}</p>
        <Link to="/entrar" className="font-semibold text-link underline">
          {t('signIn')}
        </Link>
      </div>
    );
  } else if (o.me.status) {
    action = (
      <div className="flex flex-col items-start gap-3">
        <p className="text-body-sm font-semibold text-fg">
          {t('apply.status', { status: t(`applications.status.${o.me.status}`) })}
        </p>
        <Button
          type="button"
          variant="ghost"
          loading={application.isPending}
          onClick={() => application.mutate({ apply: false })}
        >
          {t('apply.withdraw')}
        </Button>
      </div>
    );
  } else if (o.status === 'closed') {
    action = <p className="text-body-sm text-fg">{t('apply.closed')}</p>;
  } else {
    action = (
      <form onSubmit={submit} className="flex flex-col gap-3" noValidate>
        <label htmlFor="mensagem" className="text-body-sm font-semibold text-fg">
          {t('apply.message')}
        </label>
        <textarea
          id="mensagem"
          name="message"
          rows={3}
          maxLength={500}
          className="rounded-md border border-line bg-canvas px-3 py-2 text-body text-fg"
        />
        <label className="flex items-start gap-2 text-body-sm text-fg">
          <input type="checkbox" name="consent" className="mt-1 size-5 shrink-0 accent-primary" />
          {t('apply.consent')}
        </label>
        {missingConsent && <FormMessage tone="error">{t('errors.consent')}</FormMessage>}
        <div>
          <Button type="submit" loading={application.isPending}>
            {t('apply.submit')}
          </Button>
        </div>
      </form>
    );
  }

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6 p-8">
      <div className="flex flex-col gap-2">
        <h1 className="font-editorial text-h2 text-fg">{o.title}</h1>
        <CopyLinkButton target={{ kind: 'opportunity', slug: o.slug }} />
      </div>
      <p className="text-body whitespace-pre-line text-fg">{o.description}</p>
      <dl className="grid gap-3 rounded-xl bg-card p-6 shadow-sm sm:grid-cols-2">
        <div>
          <dt className="text-caption text-fg-muted">{t('facts.areas')}</dt>
          <dd className="text-body-sm font-semibold text-fg">
            {o.areas.map((a) => t(`areas.${a}`)).join(', ')}
          </dd>
        </div>
        <div>
          <dt className="text-caption text-fg-muted">{t('facts.where')}</dt>
          <dd className="text-body-sm font-semibold text-fg">{place(o)}</dd>
        </div>
      </dl>
      <section
        aria-labelledby="candidatura"
        className="flex flex-col gap-3 rounded-xl bg-card p-6 shadow-sm"
      >
        <h2 id="candidatura" className="font-heading text-h5 text-fg">
          {t('apply.title')}
        </h2>
        {action}
        {done && (
          <FormMessage tone="success">
            {done === 'ok' ? t('apply.done') : t('apply.withdrawn')}
          </FormMessage>
        )}
        {application.isError && <FormMessage tone="error">{failureText}</FormMessage>}
        <p className="text-caption text-fg-muted">{t('privacy')}</p>
      </section>
    </div>
  );
}

/** Rota /voluntariado/$slug (2.10c). O slug é validado antes de qualquer pedido. */
export function OpportunityPage() {
  const t = useTranslations();
  const { slug } = useParams({ from: '/voluntariado/$slug' });
  const valid = slugSchema.safeParse(slug);
  const api = useApi();
  const { status } = useSession();
  const query = useQuery({
    queryKey: [...KEY, 'opportunity', slug, status],
    queryFn: () => api.volunteering.get(valid.data ?? ''),
    enabled: valid.success,
  });
  const notFound =
    !valid.success || (query.error instanceof ApiClientError && query.error.status === 404);

  return (
    <VolunteeringGate>
      {notFound ? (
        <EmptyState message={t('volunteering.notFound')} className="m-8" />
      ) : query.isPending ? (
        <LoadingState label={t('states.loading')} className="m-8" />
      ) : query.isError ? (
        <div className="m-8">
          <LoadError error={query.error} onRetry={() => void query.refetch()} />
        </div>
      ) : (
        <OpportunityView key={query.dataUpdatedAt} opportunity={query.data} />
      )}
    </VolunteeringGate>
  );
}
