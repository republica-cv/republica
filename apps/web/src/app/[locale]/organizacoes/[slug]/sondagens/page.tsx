import { sectionPath } from '@republica/deep-links';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { PageHeader, PageShell } from '@/components/content/page-header';
import { PollList } from '@/components/polls/poll-list';
import { getFlags, isFlagOn } from '@/lib/flags';
import { loadOrganization } from '@/lib/organizations/data';
import { organizationPath, ORGANIZATIONS_PATH } from '@/lib/organizations/paths';
import { requireSection } from '@/lib/organizations/sections';
import { pageAlternates } from '@/lib/seo';

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/organizacoes/[slug]/sondagens'>): Promise<Metadata> {
  const { locale, slug } = await params;
  const t = await getTranslations({ locale, namespace: 'polls' });
  const org = await loadOrganization(locale, slug);
  const name = org && org !== 'error' ? org.name : null;
  return {
    title: name ? `${t('title')} · ${name}` : t('title'),
    alternates: pageAlternates(sectionPath('polls', slug), locale),
  };
}

/**
 * As sondagens de uma organização (3B.7c): abertas ou fechadas, mais recentes primeiro. As internas
 * só aparecem a quem pode responder (a API decide). Só com a flag `polls`.
 */
export default async function OrganizationPollsPage({
  params,
  searchParams,
}: PageProps<'/[locale]/organizacoes/[slug]/sondagens'>) {
  const { locale, slug } = await params;
  const org = await requireSection(locale, slug, 'polls');
  setRequestLocale(locale);
  const query = await searchParams;
  if (!isFlagOn(await getFlags(locale), 'polls')) notFound();
  const t = await getTranslations('polls');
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
      <PollList locale={locale} query={query} organization={slug} />
    </PageShell>
  );
}
