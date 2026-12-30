import { sectionPath } from '@republica/deep-links';
import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { EventList } from '@/components/agenda/event-list';
import { ComingSoon } from '@/components/content/coming-soon';
import { PageHeader, PageShell } from '@/components/content/page-header';
import { getFlags, isFlagOn } from '@/lib/flags';
import { loadOrganization } from '@/lib/organizations/data';
import { organizationPath, ORGANIZATIONS_PATH } from '@/lib/organizations/paths';
import { requireSection } from '@/lib/organizations/sections';
import { pageAlternates } from '@/lib/seo';

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/organizacoes/[slug]/agenda'>): Promise<Metadata> {
  const { locale, slug } = await params;
  const t = await getTranslations({ locale, namespace: 'agenda' });
  const org = await loadOrganization(locale, slug);
  const name = org && org !== 'error' ? org.name : null;
  return {
    title: name ? `${t('title')} · ${name}` : t('title'),
    ...(name && { description: t('organizationIntro', { organization: name }) }),
    alternates: pageAlternates(sectionPath('agenda', slug), locale),
  };
}

/**
 * A agenda de uma organização (entregas 2.9b e 3B.8a): os eventos dela que vêm aí ou os que
 * passaram; os internos só para quem se pode inscrever (a API decide). A página de cada
 * evento é na Ágora. Sem a flag `events`, continua "em construção".
 */
export default async function OrganizationAgendaPage({
  params,
  searchParams,
}: PageProps<'/[locale]/organizacoes/[slug]/agenda'>) {
  const { locale, slug } = await params;
  const org = await requireSection(locale, slug, 'agenda');
  setRequestLocale(locale);
  const tNav = await getTranslations('nav');
  if (!isFlagOn(await getFlags(locale), 'events')) return <ComingSoon label={tNav('agenda')} />;
  const t = await getTranslations('agenda');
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
      />
      <EventList locale={locale} query={await searchParams} organization={slug} />
    </PageShell>
  );
}
