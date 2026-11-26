import { Button, Card, EmptyState, ErrorState, FormMessage } from '@republica/ui';
import { DIASPORA_COUNTRIES } from '@republica/validation';
import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import type { ReactNode } from 'react';
import { ComingSoon } from '@/components/content/coming-soon';
import { PageHeader, PageShell } from '@/components/content/page-header';
import { OpportunityItem } from '@/components/volunteering/items';
import { VolunteerProfileForm } from '@/components/volunteering/profile-form';
import { ClientMessages } from '@/i18n/client-messages';
import { Link } from '@/i18n/navigation';
import { load, serverApi } from '@/lib/api';
import { signInPath } from '@/lib/auth/paths';
import { authedApi, getMe } from '@/lib/auth/server';
import { getFlags, isFlagOn } from '@/lib/flags';
import { pageAlternates, searchParam } from '@/lib/seo';
import { deleteVolunteerAction } from '@/lib/volunteering/actions';
import { VOLUNTEER_PAGE } from '@/lib/volunteering/paths';

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/participar/voluntario'>): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'volunteering' });
  return {
    title: t('title'),
    description: t('intro'),
    alternates: pageAlternates(VOLUNTEER_PAGE, locale),
  };
}

/** Países da diáspora com o nome no idioma da página, por ordem alfabética. */
function countryOptions(locale: string) {
  const names = new Intl.DisplayNames([locale], { type: 'region' });
  return DIASPORA_COUNTRIES.map((code) => ({ code, name: names.of(code) ?? code })).sort((a, b) =>
    a.name.localeCompare(b.name, locale),
  );
}

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3">
      <h2 id={id} className="font-heading text-h4 text-fg">
        {title}
      </h2>
      {children}
    </section>
  );
}

/**
 * Voluntariado (entrega 2.10b): o meu perfil, sugestões com o porquê, as minhas candidaturas
 * e as oportunidades abertas. Sem cache (dados pessoais). Só com a flag `volunteering`.
 */
export default async function VolunteerPage({
  params,
  searchParams,
}: PageProps<'/[locale]/participar/voluntario'>) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('volunteering');
  if (!isFlagOn(await getFlags(locale), 'volunteering')) return <ComingSoon label={t('title')} />;
  const query = await searchParams;
  const me = await getMe(locale);
  const api = await authedApi(locale);
  const [opportunities, mine, matches, applications] = await Promise.all([
    load(() => api.volunteering.list({ limit: 30 })),
    me ? load(() => api.me.volunteer.get()) : Promise.resolve(null),
    me ? load(() => api.me.volunteer.matches()) : Promise.resolve(null),
    me ? load(() => api.me.volunteer.applications()) : Promise.resolve(null),
  ]);
  const profile = mine?.ok ? mine.data.profile : null;
  const territory = me ? await load(() => serverApi(locale).territory()) : null;
  const done = searchParam(query, 'perfil');

  return (
    <PageShell>
      <PageHeader title={t('title')} intro={t('intro')} crumbs={[{ label: t('title') }]}>
        <p className="max-w-3xl text-body-sm text-fg-muted">{t('privacy')}</p>
      </PageHeader>
      {done === 'guardado' && <FormMessage tone="success">{t('profile.saved')}</FormMessage>}
      {done === 'apagado' && <FormMessage tone="success">{t('profile.deleted')}</FormMessage>}

      <div className="grid gap-6 desktop:grid-cols-[3fr_2fr]">
        <div className="flex flex-col gap-6">
          {me && profile && (
            <Section id="sugestoes" title={t('matches.title')}>
              <Card className="p-5">
                {!matches?.ok ? (
                  <ErrorState message={t('opportunities.error')} />
                ) : matches.data.data.length === 0 ? (
                  <EmptyState message={t('matches.empty')} />
                ) : (
                  <ul className="divide-y divide-line">
                    {matches.data.data.map((m) => (
                      <li key={m.opportunity.id} className="py-4 first:pt-0 last:pb-0">
                        <OpportunityItem opportunity={m.opportunity} reasons={m.reasons} />
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            </Section>
          )}

          <Section id="oportunidades" title={t('opportunities.title')}>
            <Card className="p-5">
              {!opportunities.ok ? (
                <ErrorState message={t('opportunities.error')} />
              ) : opportunities.data.data.length === 0 ? (
                <EmptyState message={t('opportunities.empty')} />
              ) : (
                <ul className="divide-y divide-line">
                  {opportunities.data.data.map((o) => (
                    <li key={o.id} className="py-4 first:pt-0 last:pb-0">
                      <OpportunityItem opportunity={o} />
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </Section>
        </div>

        <div className="flex flex-col gap-6">
          <Section id="perfil" title={t('profile.title')}>
            <Card className="flex flex-col gap-4 p-5">
              {!me ? (
                <p className="text-body-sm text-fg">
                  {t.rich('profile.signIn', {
                    link: (chunks) => (
                      <Link
                        href={signInPath(VOLUNTEER_PAGE)}
                        className="font-semibold text-link underline underline-offset-2"
                      >
                        {chunks}
                      </Link>
                    ),
                  })}
                </p>
              ) : mine && !mine.ok ? (
                <ErrorState message={t('errors.unavailable')} />
              ) : (
                <>
                  <ClientMessages namespaces={['volunteering']}>
                    <VolunteerProfileForm
                      profile={profile}
                      regions={territory?.ok ? territory.data.regions : []}
                      countries={countryOptions(locale)}
                    />
                  </ClientMessages>
                  {profile && (
                    <details>
                      <summary className="inline-flex min-h-11 cursor-pointer items-center text-body-sm font-semibold text-link underline underline-offset-2">
                        {t('profile.delete')}
                      </summary>
                      <form action={deleteVolunteerAction} className="flex flex-col gap-2 py-2">
                        <input type="hidden" name="locale" value={locale} />
                        <p className="text-body-sm text-fg">{t('profile.deleteConfirm')}</p>
                        <div>
                          <Button type="submit" size="sm" variant="secondary">
                            {t('profile.deleteYes')}
                          </Button>
                        </div>
                      </form>
                    </details>
                  )}
                </>
              )}
            </Card>
          </Section>

          {me && (
            <Section id="candidaturas" title={t('applications.title')}>
              <Card className="p-5">
                {!applications?.ok ? (
                  <ErrorState message={t('errors.unavailable')} />
                ) : applications.data.data.length === 0 ? (
                  <p className="text-body-sm text-fg-muted">{t('applications.empty')}</p>
                ) : (
                  <ul className="flex flex-col gap-3">
                    {applications.data.data.map((a) => (
                      <li key={a.opportunity.id} className="flex flex-col gap-0.5">
                        <Link
                          href={`${VOLUNTEER_PAGE}/${a.opportunity.slug}`}
                          className="font-semibold text-link hover:underline"
                        >
                          {a.opportunity.title}
                        </Link>
                        <span className="text-caption text-fg-muted">
                          {t(`applications.status.${a.status}`)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            </Section>
          )}
        </div>
      </div>
    </PageShell>
  );
}
