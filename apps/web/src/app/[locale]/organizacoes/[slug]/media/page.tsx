import { EmptyState, ErrorState } from '@republica/ui';
import type { PostType } from '@republica/validation';
import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { SectionCard } from '@/components/home/section-card';
import { PostItem } from '@/components/content/items';
import { PageHeader, PageShell } from '@/components/content/page-header';
import { POST_SECTIONS, postSectionPath } from '@/components/content/post-pages';
import { load } from '@/lib/api';
import { authedApi } from '@/lib/auth/server';
import { pageAlternates } from '@/lib/seo';
import { organizationCrumbs } from '@/lib/organizations/crumbs';
import { requireSection } from '@/lib/organizations/sections';
import { sectionPath } from '@republica/deep-links';

export const revalidate = 60;

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/organizacoes/[slug]/media'>): Promise<Metadata> {
  const { locale, slug } = await params;
  const t = await getTranslations({ locale, namespace: 'mediaPage' });
  return {
    title: t('title'),
    description: t('intro'),
    alternates: pageAlternates(sectionPath('media', slug), locale),
  };
}

export default async function MediaPage({
  params,
}: PageProps<'/[locale]/organizacoes/[slug]/media'>) {
  const { locale, slug: org } = await params;
  const organization = await requireSection(locale, org, 'news');
  setRequestLocale(locale);
  const { name, crumbs } = await organizationCrumbs(organization, org);
  // Com a sessão de quem vê: também as internas da organização dele (3B.8d).
  const api = await authedApi(locale);
  const t = await getTranslations();
  const types: PostType[] = ['news', 'article'];
  const results = await Promise.all(
    types.map((type) =>
      load(async () => (await api.posts.list({ type, organization: org, limit: 6 })).data),
    ),
  );

  return (
    <PageShell>
      <PageHeader
        title={t('mediaPage.title')}
        intro={
          name ? t('mediaPage.organizationIntro', { organization: name }) : t('mediaPage.intro')
        }
        crumbs={[...crumbs, { label: t('mediaPage.title') }]}
      />
      <div className="grid gap-6 desktop:grid-cols-2">
        {types.map((type, i) => {
          const result = results[i];
          const section = POST_SECTIONS[type];
          return (
            <SectionCard
              key={type}
              id={`media-${type}`}
              title={t(`mediaPage.${section.label}`)}
              seeAll={{ href: postSectionPath(type, org), label: t('mediaPage.seeAll') }}
            >
              {!result?.ok ? (
                <ErrorState message={t('states.error')} />
              ) : result.data.length === 0 ? (
                <EmptyState message={t('mediaPage.empty')} />
              ) : (
                <ul className="flex flex-col gap-5">
                  {result.data.map((post) => (
                    <li key={post.id}>
                      <PostItem post={post} />
                    </li>
                  ))}
                </ul>
              )}
            </SectionCard>
          );
        })}
      </div>
    </PageShell>
  );
}
