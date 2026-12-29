import { FIRST_ORGANIZATION_SLUG, sectionPath } from '@republica/deep-links';
import { Button, Card, ErrorState, FormMessage } from '@republica/ui';
import { DIASPORA_COUNTRIES, MEMBERSHIP_TEXT_VERSION } from '@republica/validation';
import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { PageHeader, PageShell } from '@/components/content/page-header';
import { FiliationForm, FollowForm } from '@/components/membership/membership-form';
import { LinkStatus, Onboarding } from '@/components/membership/membership-status';
import { ClientMessages } from '@/i18n/client-messages';
import { Link } from '@/i18n/navigation';
import { load, serverApi } from '@/lib/api';
import { signInPath } from '@/lib/auth/paths';
import { authedApi, getMe } from '@/lib/auth/server';
import { loadOrganization } from '@/lib/organizations/data';
import { organizationPath, ORGANIZATIONS_PATH } from '@/lib/organizations/paths';
import { requireSection } from '@/lib/organizations/sections';
import { pageAlternates, searchParam } from '@/lib/seo';

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/organizacoes/[slug]/membro'>): Promise<Metadata> {
  const { locale, slug } = await params;
  const t = await getTranslations({ locale, namespace: 'membership' });
  const org = await loadOrganization(locale, slug);
  const name = org && org !== 'error' ? org.name : null;
  return {
    title: name ? `${t('page.title')} · ${name}` : t('page.title'),
    ...(name && { description: t('page.intro', { organization: name }) }),
    alternates: pageAlternates(sectionPath('membership', slug), locale),
  };
}

/** Países da diáspora com o nome no idioma da página, por ordem alfabética. */
function countryOptions(locale: string) {
  const names = new Intl.DisplayNames([locale], { type: 'region' });
  return DIASPORA_COUNTRIES.map((code) => ({ code, name: names.of(code) ?? code })).sort((a, b) =>
    a.name.localeCompare(b.name, locale),
  );
}

const ACTIVE = ['pending', 'approved'];

/**
 * Seguir ou filiar-se numa organização (3B.6b; antes, a adesão ao movimento, 2.2b). Seguir é
 * imediato, com o consentimento para essa organização; a filiação é revista pela direção dela
 * (nos partidos, com a declaração do art. 13.º e uma só filiação partidária ativa). O
 * Movimento Libertário mantém os textos dele (provisórios, DEMO) e o acolhimento.
 */
export default async function MembershipPage({
  params,
  searchParams,
}: PageProps<'/[locale]/organizacoes/[slug]/membro'>) {
  const { locale, slug } = await params;
  const org = await requireSection(locale, slug, 'membership');
  setRequestLocale(locale);
  const t = await getTranslations('membership');
  const to = await getTranslations('organizations');
  const crumbs = [{ label: to('title'), href: ORGANIZATIONS_PATH }];

  if (org === 'error') {
    return (
      <PageShell>
        <PageHeader title={t('page.title')} crumbs={[...crumbs, { label: t('page.crumb') }]} />
        <ErrorState message={t('errors.unavailable')} />
      </PageShell>
    );
  }

  const path = sectionPath('membership', org.slug);
  const first = org.slug === FIRST_ORGANIZATION_SLUG;
  const organization = { slug: org.slug, name: org.name, kind: org.kind, first };
  const me = await getMe(locale);
  const api = me ? await authedApi(locale) : null;
  const mine = api
    ? await load(async () => (await api.me.organizationLink.get(org.slug)).link)
    : null;
  const link = mine?.ok ? mine.data : null;
  const active = link !== null && ACTIVE.includes(link.status);
  const member = active && link.kind === 'member';
  const supporter = active && link.kind === 'supporter';
  const canFollow = Boolean(me && mine?.ok && !active);
  const canRequest = Boolean(me && mine?.ok && !member);
  const territory = canRequest ? await load(() => serverApi(locale).territory()) : null;
  // O acolhimento só existe, por agora, no Movimento Libertário.
  const onboarding =
    api && first && member && link.status === 'approved'
      ? await load(async () => (await api.me.membership.get()).membership?.onboarding ?? [])
      : null;
  const query = await searchParams;
  const sent = searchParam(query, 'enviado') === '1';
  const followed = searchParam(query, 'seguir') === '1';

  const how = [
    t('how.follow'),
    t('how.request'),
    t('how.review'),
    ...(first ? [t('how.welcome')] : []),
  ];
  const sections = [
    ...(first
      ? [
          { id: 'beneficios', title: t('benefits.title'), body: t('benefits.body') },
          {
            id: 'principios',
            title: t('principles.title'),
            body: t('principles.body'),
            note: t('version', { version: MEMBERSHIP_TEXT_VERSION }),
          },
        ]
      : []),
    {
      id: 'dados',
      title: t('data.title'),
      body: t('data.body', { organization: org.name }),
    },
  ];

  return (
    <PageShell>
      <PageHeader
        title={t('page.title')}
        intro={t('page.intro', { organization: org.name })}
        crumbs={[
          ...crumbs,
          { label: org.name, href: organizationPath(org.slug) },
          { label: t('page.crumb') },
        ]}
      />

      <div className="grid gap-6 desktop:grid-cols-[3fr_2fr]">
        <div className="flex flex-col gap-6">
          {sent && <FormMessage tone="success">{t('status.sent')}</FormMessage>}
          {followed && <FormMessage tone="success">{t('follow.done')}</FormMessage>}
          {mine && !mine.ok && <ErrorState message={t('errors.unavailable')} />}
          {link && <LinkStatus slug={org.slug} link={link} />}
          {onboarding?.ok && <Onboarding done={onboarding.data} />}

          {!me && (
            <Card className="flex flex-col gap-3 p-5">
              <p className="text-body text-fg">{t('signedOut')}</p>
              <div className="flex flex-wrap gap-3">
                <Button asChild>
                  <Link href={signInPath(path)}>{t('signIn')}</Link>
                </Button>
                <Button asChild variant="secondary">
                  <Link href="/criar-conta">{t('createAccount')}</Link>
                </Button>
              </div>
            </Card>
          )}

          {(canFollow || canRequest) && (
            <ClientMessages namespaces={['membership']}>
              {canFollow && (
                <Card className="p-5">
                  <section
                    id="seguir"
                    aria-labelledby="sec-seguir"
                    className="flex scroll-mt-24 flex-col gap-4"
                  >
                    <header className="flex flex-col gap-1">
                      <h2 id="sec-seguir" className="font-heading text-h5 text-fg">
                        {t('follow.title')}
                      </h2>
                      <p className="text-body-sm text-fg-muted">
                        {t('follow.body', { organization: org.name })}
                      </p>
                    </header>
                    <FollowForm organization={organization} />
                  </section>
                </Card>
              )}
              {canRequest && (
                <Card className="p-5">
                  <section
                    id="filiacao"
                    aria-labelledby="sec-pedido"
                    className="flex scroll-mt-24 flex-col gap-4"
                  >
                    <header className="flex flex-col gap-1">
                      <h2 id="sec-pedido" className="font-heading text-h5 text-fg">
                        {t('form.title')}
                      </h2>
                      {supporter && (
                        <p className="text-body-sm text-fg-muted">{t('form.supporterNote')}</p>
                      )}
                    </header>
                    {territory?.ok ? (
                      <FiliationForm
                        organization={organization}
                        regions={territory.data.regions.map((r) => ({
                          name: r.name,
                          municipalities: r.municipalities,
                        }))}
                        countries={countryOptions(locale)}
                      />
                    ) : (
                      <ErrorState message={t('errors.unavailable')} />
                    )}
                  </section>
                </Card>
              )}
            </ClientMessages>
          )}
        </div>

        <aside className="flex flex-col gap-6">
          <Card className="p-5">
            <section aria-labelledby="sec-como" className="flex flex-col gap-3">
              <h2 id="sec-como" className="font-heading text-h5 text-fg">
                {t('how.title')}
              </h2>
              <ol className="flex list-decimal flex-col gap-2 pl-5 text-body-sm text-fg">
                {how.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
              {org.kind === 'party' && (
                <p className="text-caption text-fg-muted">{t('form.partyNote')}</p>
              )}
            </section>
          </Card>
          {sections.map((s) => (
            <Card key={s.id} className="p-5">
              <section aria-labelledby={`sec-${s.id}`} className="flex flex-col gap-2">
                <h2 id={`sec-${s.id}`} className="font-heading text-h5 text-fg">
                  {s.title}
                </h2>
                <p className="text-body-sm text-fg">{s.body}</p>
                {'note' in s && s.note && <p className="text-caption text-fg-muted">{s.note}</p>}
              </section>
            </Card>
          ))}
        </aside>
      </div>
    </PageShell>
  );
}
