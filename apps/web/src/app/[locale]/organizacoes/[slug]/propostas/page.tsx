import { Card, EmptyState, ErrorState } from '@republica/ui';
import { PROPOSAL_SECTORS, PUBLIC_PROPOSAL_STATUSES, slugSchema } from '@republica/validation';
import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { FilterForm, pick } from '@/components/content/filters';
import { contentLabels, ProposalItem } from '@/components/content/items';
import { PageHeader, PageShell } from '@/components/content/page-header';
import { CursorPagination } from '@/components/content/pagination';
import { load, serverApi } from '@/lib/api';
import { pageAlternates, searchParam } from '@/lib/seo';
import { organizationCrumbs } from '@/lib/organizations/crumbs';
import { requireSection } from '@/lib/organizations/sections';
import { sectionPath } from '@republica/deep-links';

const PAGE_SIZE = 12;

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/organizacoes/[slug]/propostas'>): Promise<Metadata> {
  const { locale, slug } = await params;
  const t = await getTranslations({ locale, namespace: 'proposalsPage' });
  return {
    title: t('title'),
    description: t('intro'),
    alternates: pageAlternates(sectionPath('proposals', slug), locale),
  };
}

export default async function ProposalsPage({
  params,
  searchParams,
}: PageProps<'/[locale]/organizacoes/[slug]/propostas'>) {
  const { locale, slug: org } = await params;
  const organization = await requireSection(locale, org, 'proposals');
  setRequestLocale(locale);
  const path = sectionPath('proposals', org);
  const { name, crumbs } = await organizationCrumbs(organization, org);
  const query = await searchParams;
  const api = serverApi(locale);
  const { t, sector } = await contentLabels();

  const filters = {
    estado: pick(searchParam(query, 'estado'), PUBLIC_PROPOSAL_STATUSES),
    setor: pick(searchParam(query, 'setor'), PROPOSAL_SECTORS),
    concelho: slugSchema.safeParse(searchParam(query, 'concelho')).data,
  };
  const cursor = searchParam(query, 'cursor');

  const [territory, page] = await Promise.all([
    load(() => api.territory()),
    load(() =>
      api.proposals.list({
        limit: PAGE_SIZE,
        organization: org,
        status: filters.estado,
        sector: filters.setor,
        municipality: filters.concelho,
        cursor,
      }),
    ),
  ]);
  // Um concelho desconhecido no URL é ignorado no formulário.
  const municipalities = territory.ok ? territory.data.regions : [];
  const knownMunicipality = municipalities.some((r) =>
    r.municipalities.some((m) => m.slug === filters.concelho),
  );

  return (
    <PageShell>
      <PageHeader
        title={t('proposalsPage.title')}
        intro={
          name
            ? t('proposalsPage.organizationIntro', { organization: name })
            : t('proposalsPage.intro')
        }
        crumbs={[...crumbs, { label: t('proposalsPage.title') }]}
      />

      <FilterForm
        path={path}
        label={t('proposalsPage.filters.label')}
        allLabel={t('proposalsPage.filters.all')}
        applyLabel={t('proposalsPage.filters.apply')}
        clearLabel={t('proposalsPage.filters.clear')}
        fields={[
          {
            name: 'estado',
            label: t('proposalsPage.filters.status'),
            value: filters.estado,
            options: PUBLIC_PROPOSAL_STATUSES.map((s) => ({
              value: s,
              label: t(`proposals.status.${s}`),
            })),
          },
          {
            name: 'setor',
            label: t('proposalsPage.filters.sector'),
            value: filters.setor,
            options: PROPOSAL_SECTORS.map((s) => ({ value: s, label: sector(s) })),
          },
          {
            name: 'concelho',
            label: t('proposalsPage.filters.municipality'),
            value: knownMunicipality ? filters.concelho : undefined,
            options: municipalities.map((r) => ({
              group: r.name,
              options: r.municipalities.map((m) => ({ value: m.slug, label: m.name })),
            })),
          },
        ]}
      />

      <Card className="p-5">
        {!page.ok ? (
          <ErrorState message={t('states.error')} />
        ) : page.data.data.length === 0 ? (
          <EmptyState message={t('proposalsPage.empty')} />
        ) : (
          <ul className="divide-y divide-line">
            {page.data.data.map((p) => (
              <li key={p.id} className="py-4 first:pt-0 last:pb-0">
                <ProposalItem proposal={p} headingLevel={2} />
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
