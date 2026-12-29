import { accentVariables } from '@republica/design-system';
import { buttonVariants, Card, EmptyState, ErrorState } from '@republica/ui';
import { ORGANIZATION_KINDS, type Organization } from '@republica/validation';
import { ExternalLink } from 'lucide-react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import type { CSSProperties } from 'react';
import { PageHeader, PageShell } from '@/components/content/page-header';
import { Section } from '@/components/territory/units';
import { Link } from '@/i18n/navigation';
import { load, serverApi } from '@/lib/api';
import { config } from '@/lib/config';
import { getPublicFlags, isFlagOn } from '@/lib/flags';
import { organizationPath, ORGANIZATIONS_PATH } from '@/lib/organizations/paths';
import { pageAlternates } from '@/lib/seo';

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/organizacoes'>): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'organizations' });
  return {
    title: t('title'),
    description: t('intro'),
    alternates: pageAlternates(ORGANIZATIONS_PATH, locale),
  };
}

const SECTION = { party: 'parties', association: 'associations' } as const;

/** Uma organização na lista: a faixa e o nome com a cor dela (tons acessíveis). */
async function OrganizationCard({ org }: { org: Organization }) {
  const t = await getTranslations('organizations');
  return (
    <li style={accentVariables(org.accentColor) as CSSProperties | undefined}>
      <Card className="flex h-full overflow-hidden">
        <span aria-hidden className="org-band w-2 shrink-0" />
        <div className="flex flex-col gap-2 p-5">
          <h3 className="font-heading text-h6">
            <Link href={organizationPath(org.slug)} className="org-text hover:underline">
              {org.name}
            </Link>
          </h3>
          <p className="text-body-sm text-fg-muted">
            {[t(`kind.${org.kind}`), org.acronym].filter(Boolean).join(' · ')}
          </p>
          {org.description && (
            <p className="line-clamp-3 text-body-sm text-fg">{org.description}</p>
          )}
        </div>
      </Card>
    </li>
  );
}

/**
 * Organizações (ADR-019, entrega 3B.5a): os partidos e as associações verificados, cada
 * grupo por ordem alfabética, sem destaques. Público e em cache. Só com a flag
 * `organizations`.
 */
export default async function OrganizationsPage({ params }: PageProps<'/[locale]/organizacoes'>) {
  const { locale } = await params;
  setRequestLocale(locale);
  if (!isFlagOn(await getPublicFlags(), 'organizations')) notFound();
  const t = await getTranslations('organizations');
  const list = await load(() => serverApi(locale).organizations.list());
  const byKind = (kind: Organization['kind']) =>
    list.ok
      ? list.data.data
          .filter((o) => o.kind === kind)
          .sort((a, b) => a.name.localeCompare(b.name, locale))
      : [];

  return (
    <PageShell>
      <PageHeader title={t('title')} intro={t('intro')} crumbs={[{ label: t('title') }]}>
        {list.ok && list.data.data.length > 0 && (
          <nav aria-label={t('filter')}>
            <ul className="flex flex-wrap gap-2">
              {ORGANIZATION_KINDS.map((kind) => (
                <li key={kind}>
                  <a
                    href={`#${SECTION[kind]}`}
                    className="inline-flex min-h-11 items-center rounded-full border border-line px-4 text-body-sm font-semibold text-fg hover:bg-fg/5"
                  >
                    {t(SECTION[kind])}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        )}
      </PageHeader>

      {!list.ok ? (
        <ErrorState message={t('error')} />
      ) : list.data.data.length === 0 ? (
        <EmptyState message={t('empty')} />
      ) : (
        ORGANIZATION_KINDS.map((kind) => {
          const orgs = byKind(kind);
          return (
            <Section key={kind} id={SECTION[kind]} title={t(SECTION[kind])}>
              {orgs.length === 0 ? (
                <p className="text-body-sm text-fg-muted">{t('emptyKind')}</p>
              ) : (
                <ul aria-label={t(SECTION[kind])} className="grid gap-4 tablet:grid-cols-2">
                  {orgs.map((org) => (
                    <OrganizationCard key={org.slug} org={org} />
                  ))}
                </ul>
              )}
            </Section>
          );
        })
      )}

      {config.consoleUrl && (
        <section
          aria-labelledby="registar"
          className="flex flex-col items-start gap-3 rounded-lg border border-line p-5"
        >
          <h2 id="registar" className="font-heading text-h5 text-fg">
            {t('register.title')}
          </h2>
          <p className="max-w-2xl text-body-sm text-fg-muted">{t('register.body')}</p>
          <a
            href={`${config.consoleUrl}/registar`}
            className={buttonVariants({ variant: 'secondary' })}
          >
            {t('register.cta')}
            <ExternalLink aria-hidden />
          </a>
        </section>
      )}
    </PageShell>
  );
}
