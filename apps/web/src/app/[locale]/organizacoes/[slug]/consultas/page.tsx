import { sectionPath } from '@republica/deep-links';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { PageHeader, PageShell } from '@/components/content/page-header';
import { ConsultationList } from '@/components/consultations/consultation-list';
import { getFlags, isFlagOn } from '@/lib/flags';
import { loadOrganization } from '@/lib/organizations/data';
import { organizationPath, ORGANIZATIONS_PATH } from '@/lib/organizations/paths';
import { requireSection } from '@/lib/organizations/sections';
import { pageAlternates } from '@/lib/seo';

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/organizacoes/[slug]/consultas'>): Promise<Metadata> {
  const { locale, slug } = await params;
  const t = await getTranslations({ locale, namespace: 'consultations' });
  const org = await loadOrganization(locale, slug);
  const name = org && org !== 'error' ? org.name : null;
  return {
    title: name ? `${t('title')} · ${name}` : t('title'),
    alternates: pageAlternates(sectionPath('consultations', slug), locale),
  };
}

/**
 * As consultas de uma organização (3B.7c): abertas ou fechadas, mais recentes primeiro. As internas
 * só aparecem a quem pode responder (a API decide). Só com a flag `consultations`.
 */
export default async function OrganizationConsultationsPage({
  params,
  searchParams,
}: PageProps<'/[locale]/organizacoes/[slug]/consultas'>) {
  const { locale, slug } = await params;
  const org = await requireSection(locale, slug, 'consultations');
  setRequestLocale(locale);
  const query = await searchParams;
  if (!isFlagOn(await getFlags(locale), 'consultations')) notFound();
  const t = await getTranslations('consultations');
  const to = await getTranslations('organizations');
  const name = org === 'error' ? null : org.name;
  return (
    <PageShell>
      <PageHeader
        title={t('title')}
        intro={name ? t('organizationIntro', { organization: name }) : t('intro')}
        crumbs={[
          { label: to('title'), href: ORGANIZATIONS_PATH },
          ...(name ? [{ label: name, href: organizationPath(slug) }] : []),
          { label: t('title') },
        ]}
      >
        <p className="max-w-3xl text-body-sm text-fg-muted">{t('privacy')}</p>
      </PageHeader>
      <ConsultationList locale={locale} query={query} organization={slug} />
    </PageShell>
  );
}
