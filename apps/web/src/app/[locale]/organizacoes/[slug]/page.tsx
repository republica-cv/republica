import { sectionPath } from '@republica/deep-links';
import { accentVariables } from '@republica/design-system';
import { buttonVariants, ErrorState } from '@republica/ui';
import { BadgeCheck, Globe, Mail } from 'lucide-react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { OrganizationSymbol } from '@/components/organizations/symbol';
import type { CSSProperties } from 'react';
import { Breadcrumbs, PageShell } from '@/components/content/page-header';
import { DemoNote, Section } from '@/components/territory/units';
import { Link } from '@/i18n/navigation';
import { getPublicFlags, isFlagOn } from '@/lib/flags';
import { ORGANIZATION_SECTION_NAV } from '@/lib/navigation';
import { loadOrganization } from '@/lib/organizations/data';
import { organizationPath, ORGANIZATIONS_PATH } from '@/lib/organizations/paths';
import { pageAlternates } from '@/lib/seo';

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/organizacoes/[slug]'>): Promise<Metadata> {
  const { locale, slug } = await params;
  const t = await getTranslations({ locale, namespace: 'organizations' });
  const org = await loadOrganization(locale, slug);
  if (!org || org === 'error') return { title: t('organization') };
  return {
    title: org.name,
    ...(org.description && { description: org.description }),
    alternates: pageAlternates(organizationPath(slug), locale, { translations: false }),
  };
}

/**
 * A página pública de uma organização (3B.5a): a faixa e o nome com a cor dela (tons
 * acessíveis), o que faz, como participar (seguir ou pedir a filiação, 3B.6b) e os contactos
 * genéricos (nunca pessoas). O layout é o da plataforma, igual para todas. Público e em
 * cache: o estado de cada pessoa vê-se na página de participar.
 */
export default async function OrganizationPage({
  params,
}: PageProps<'/[locale]/organizacoes/[slug]'>) {
  const { locale, slug } = await params;
  setRequestLocale(locale);
  if (!isFlagOn(await getPublicFlags(), 'organizations')) notFound();
  const org = await loadOrganization(locale, slug);
  if (!org) notFound();
  const t = await getTranslations('organizations');
  const crumbs = [{ label: t('title'), href: ORGANIZATIONS_PATH }];

  if (org === 'error') {
    return (
      <PageShell>
        <Breadcrumbs items={[...crumbs, { label: t('organization') }]} />
        <h1 className="font-editorial text-h2 text-fg">{t('organization')}</h1>
        <ErrorState message={t('error')} />
      </PageShell>
    );
  }

  const contacts = [
    org.contactEmail && {
      key: 'email',
      icon: Mail,
      label: t('email'),
      href: `mailto:${org.contactEmail}`,
      text: org.contactEmail,
    },
    org.website && {
      key: 'website',
      icon: Globe,
      label: t('website'),
      href: org.website,
      text: org.website.replace(/^https?:\/\//, '').replace(/\/$/, ''),
    },
  ].filter(Boolean) as {
    key: string;
    icon: typeof Mail;
    label: string;
    href: string;
    text: string;
  }[];

  // Participar tem secção própria; o resto do conteúdo, a grelha.
  const content = org.sections.filter((section) => section !== 'membership');

  return (
    <PageShell>
      <div
        className="flex flex-col gap-6"
        style={accentVariables(org.accentColor) as CSSProperties | undefined}
      >
        <header className="flex flex-col gap-3">
          <Breadcrumbs items={[...crumbs, { label: org.name }]} />
          <div className="org-band flex items-center gap-4 rounded-lg p-5">
            <OrganizationSymbol org={org} size="lg" />
            <div className="flex min-w-0 flex-col gap-1">
              <p className="text-body-sm">
                {[t(`kind.${org.kind}`), org.acronym].filter(Boolean).join(' · ')}
              </p>
              <h1 className="font-editorial text-h2 desktop:text-h1">{org.name}</h1>
            </div>
          </div>
          <p className="inline-flex items-center gap-2 text-body-sm text-fg-muted">
            <BadgeCheck aria-hidden className="size-4 shrink-0" />
            {t('verified')}
          </p>
          {org.description && <p className="max-w-3xl text-body text-fg">{org.description}</p>}
          {org.isDemo && <DemoNote>{t('demo')}</DemoNote>}
        </header>

        {org.sections.includes('membership') && (
          <Section id="participar" title={t('participate.title')}>
            <p className="max-w-3xl text-body-sm text-fg">{t('participate.body')}</p>
            <div className="flex flex-wrap gap-3">
              <Link
                href={`${sectionPath('membership', org.slug)}#seguir`}
                className={buttonVariants()}
              >
                {t('participate.follow')}
              </Link>
              <Link
                href={`${sectionPath('membership', org.slug)}#filiacao`}
                className={buttonVariants({ variant: 'secondary' })}
              >
                {t('participate.join')}
              </Link>
            </div>
          </Section>
        )}

        {content.length > 0 && (
          <Section id="nesta-base" title={t('base.title')}>
            <ul className="grid gap-3 tablet:grid-cols-2 desktop:grid-cols-3">
              {content.map((section) => {
                const { icon: Icon } = ORGANIZATION_SECTION_NAV[section];
                const href = sectionPath(section, org.slug);
                return (
                  <li key={section}>
                    <Link
                      href={href}
                      className="flex min-h-11 items-center gap-3 rounded-lg border border-line bg-card px-4 py-3 text-body-sm font-semibold text-fg hover:border-fg-muted"
                    >
                      <Icon aria-hidden className="size-5 shrink-0 text-fg-muted" />
                      {t(`base.${section}`)}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </Section>
        )}

        <Section id="contactos" title={t('contact')}>
          {contacts.length === 0 ? (
            <p className="text-body-sm text-fg-muted">{t('noContact')}</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {contacts.map(({ key, icon: Icon, label, href, text }) => (
                <li key={key} className="flex flex-wrap items-center gap-2 text-body-sm">
                  <Icon aria-hidden className="size-4 shrink-0 text-fg-muted" />
                  <span className="text-fg-muted">{label}:</span>
                  <a
                    href={href}
                    className="org-text break-all underline-offset-4 hover:underline"
                    {...(key === 'website' && { rel: 'noopener noreferrer', target: '_blank' })}
                  >
                    {text}
                  </a>
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>
    </PageShell>
  );
}
