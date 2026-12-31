import { Card, EmptyState, ErrorState } from '@republica/ui';
import { DOCUMENT_CATEGORIES } from '@republica/validation';
import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { FilterForm, pick } from '@/components/content/filters';
import { DocumentItem } from '@/components/content/items';
import { PageHeader, PageShell } from '@/components/content/page-header';
import { CursorPagination } from '@/components/content/pagination';
import { load } from '@/lib/api';
import { authedApi } from '@/lib/auth/server';
import { pageAlternates, searchParam } from '@/lib/seo';
import { organizationCrumbs } from '@/lib/organizations/crumbs';
import { requireSection } from '@/lib/organizations/sections';
import { sectionPath } from '@republica/deep-links';

const PAGE_SIZE = 12;

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/organizacoes/[slug]/documentos'>): Promise<Metadata> {
  const { locale, slug } = await params;
  const t = await getTranslations({ locale, namespace: 'documentsPage' });
  return {
    title: t('title'),
    description: t('intro'),
    alternates: pageAlternates(sectionPath('documents', slug), locale),
  };
}

export default async function DocumentsPage({
  params,
  searchParams,
}: PageProps<'/[locale]/organizacoes/[slug]/documentos'>) {
  const { locale, slug: org } = await params;
  const organization = await requireSection(locale, org, 'documents');
  setRequestLocale(locale);
  const path = sectionPath('documents', org);
  const { name, crumbs } = await organizationCrumbs(organization, org);
  const query = await searchParams;
  const t = await getTranslations();
  const filters = { categoria: pick(searchParam(query, 'categoria'), DOCUMENT_CATEGORIES) };
  const cursor = searchParam(query, 'cursor');
  const page = await load(async () =>
    // Com a sessão de quem vê: também os internos da organização dele (3B.8d).
    (await authedApi(locale)).documents.list({
      limit: PAGE_SIZE,
      organization: org,
      category: filters.categoria,
      cursor,
    }),
  );

  return (
    <PageShell>
      <PageHeader
        title={t('documentsPage.title')}
        intro={
          name
            ? t('documentsPage.organizationIntro', { organization: name })
            : t('documentsPage.intro')
        }
        crumbs={[...crumbs, { label: t('documentsPage.title') }]}
      />
      <FilterForm
        path={path}
        label={t('documentsPage.filters.label')}
        allLabel={t('documentsPage.filters.all')}
        applyLabel={t('documentsPage.filters.apply')}
        clearLabel={t('documentsPage.filters.clear')}
        fields={[
          {
            name: 'categoria',
            label: t('documentsPage.filters.category'),
            value: filters.categoria,
            options: DOCUMENT_CATEGORIES.map((c) => ({
              value: c,
              label: t(`documentsPage.categories.${c}`),
            })),
          },
        ]}
      />
      <Card className="p-5">
        {!page.ok ? (
          <ErrorState message={t('states.error')} />
        ) : page.data.data.length === 0 ? (
          <EmptyState message={t('documentsPage.empty')} />
        ) : (
          <ul className="flex flex-col gap-5">
            {page.data.data.map((d) => (
              <li key={d.id}>
                <DocumentItem document={d} />
              </li>
            ))}
          </ul>
        )}
      </Card>
      {page.ok && (
        <CursorPagination
          path={path}
          filters={filters}
          cursor={cursor}
          nextCursor={page.data.nextCursor}
        />
      )}
    </PageShell>
  );
}
