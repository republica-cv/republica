import { Button, Card, ErrorState, FormMessage } from '@republica/ui';
import { DIASPORA_COUNTRIES, MEMBERSHIP_TEXT_VERSION } from '@republica/validation';
import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { PageHeader, PageShell } from '@/components/content/page-header';
import { MembershipForm } from '@/components/membership/membership-form';
import { MembershipStatus, Onboarding } from '@/components/membership/membership-status';
import { ClientMessages } from '@/i18n/client-messages';
import { Link } from '@/i18n/navigation';
import { load, serverApi } from '@/lib/api';
import { signInPath } from '@/lib/auth/paths';
import { authedApi, getMe } from '@/lib/auth/server';
import { pageAlternates, searchParam } from '@/lib/seo';
import { requireSection } from '@/lib/organizations/sections';
import { sectionPath } from '@republica/deep-links';

const PATH = sectionPath('membership');

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/organizacoes/[slug]/membro'>): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'membership' });
  return { title: t('title'), description: t('intro'), alternates: pageAlternates(PATH, locale) };
}

/** Países da diáspora com o nome no idioma da página, por ordem alfabética. */
function countryOptions(locale: string) {
  const names = new Intl.DisplayNames([locale], { type: 'region' });
  return DIASPORA_COUNTRIES.map((code) => ({ code, name: names.of(code) ?? code })).sort((a, b) =>
    a.name.localeCompare(b.name, locale),
  );
}

/**
 * Ser membro (entrega 2.2b): explicação, benefícios e princípios (provisórios, DEMO),
 * e, conforme a pessoa: entrar, pedir, estado do pedido ou acolhimento.
 */
export default async function MembershipPage({
  params,
  searchParams,
}: PageProps<'/[locale]/organizacoes/[slug]/membro'>) {
  const { locale, slug: org } = await params;
  await requireSection(locale, org, 'membership');
  setRequestLocale(locale);
  const t = await getTranslations('membership');
  const me = await getMe(locale);
  const mine = me
    ? await load(async () => (await (await authedApi(locale)).me.membership.get()).membership)
    : null;
  const membership = mine?.ok ? mine.data : null;
  const canRequest =
    me && mine?.ok && (!membership || ['rejected', 'cancelled'].includes(membership.status));
  const territory = canRequest ? await load(() => serverApi(locale).territory()) : null;
  const sent = searchParam(await searchParams, 'enviado') === '1';

  const sections = [
    { id: 'beneficios', title: t('benefits.title'), body: t('benefits.body') },
    {
      id: 'principios',
      title: t('principles.title'),
      body: t('principles.body'),
      note: t('version', { version: MEMBERSHIP_TEXT_VERSION }),
    },
    { id: 'dados', title: t('data.title'), body: t('data.body') },
  ];

  return (
    <PageShell>
      <PageHeader title={t('title')} intro={t('intro')} crumbs={[{ label: t('title') }]} />

      <div className="grid gap-6 desktop:grid-cols-[3fr_2fr]">
        <div className="flex flex-col gap-6">
          {sent && <FormMessage tone="success">{t('status.sent')}</FormMessage>}
          {membership && <MembershipStatus membership={membership} />}
          {membership?.status === 'approved' && <Onboarding done={membership.onboarding} />}
          {mine && !mine.ok && <ErrorState message={t('errors.unavailable')} />}

          {!me && (
            <Card className="flex flex-col gap-3 p-5">
              <p className="text-body text-fg">{t('signedOut')}</p>
              <div className="flex flex-wrap gap-3">
                <Button asChild>
                  <Link href={signInPath(PATH)}>{t('signIn')}</Link>
                </Button>
                <Button asChild variant="secondary">
                  <Link href="/criar-conta">{t('createAccount')}</Link>
                </Button>
              </div>
            </Card>
          )}

          {canRequest && (
            <Card className="p-5">
              <section aria-labelledby="sec-pedido" className="flex flex-col gap-4">
                <h2 id="sec-pedido" className="font-heading text-h5 text-fg">
                  {t('form.title')}
                </h2>
                {territory?.ok ? (
                  <ClientMessages namespaces={['membership']}>
                    <MembershipForm
                      regions={territory.data.regions.map((r) => ({
                        name: r.name,
                        municipalities: r.municipalities,
                      }))}
                      countries={countryOptions(locale)}
                    />
                  </ClientMessages>
                ) : (
                  <ErrorState message={t('errors.unavailable')} />
                )}
              </section>
            </Card>
          )}
        </div>

        <aside className="flex flex-col gap-6">
          <Card className="p-5">
            <section aria-labelledby="sec-como" className="flex flex-col gap-3">
              <h2 id="sec-como" className="font-heading text-h5 text-fg">
                {t('how.title')}
              </h2>
              <ol className="flex list-decimal flex-col gap-2 pl-5 text-body-sm text-fg">
                <li>{t('how.request')}</li>
                <li>{t('how.review')}</li>
                <li>{t('how.welcome')}</li>
              </ol>
            </section>
          </Card>
          {sections.map((s) => (
            <Card key={s.id} className="p-5">
              <section aria-labelledby={`sec-${s.id}`} className="flex flex-col gap-2">
                <h2 id={`sec-${s.id}`} className="font-heading text-h5 text-fg">
                  {s.title}
                </h2>
                <p className="text-body-sm text-fg">{s.body}</p>
                {s.note && <p className="text-caption text-fg-muted">{s.note}</p>}
              </section>
            </Card>
          ))}
        </aside>
      </div>
    </PageShell>
  );
}
