import { ApiClientError, documentFileUrl } from '@republica/api-client';
import { buttonVariants, Card, ErrorState } from '@republica/ui';
import { Download, FileClock } from 'lucide-react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { cache } from 'react';
import { InternalTag } from '@/components/content/items';
import { PageHeader, PageShell } from '@/components/content/page-header';
import type { serverApi } from '@/lib/api';
import { authedApi } from '@/lib/auth/server';
import { config } from '@/lib/config';
import { formatDate, formatFileSize } from '@republica/localization/format';
import { pageAlternates } from '@/lib/seo';
import { organizationCrumbs } from '@/lib/organizations/crumbs';
import { requireSection } from '@/lib/organizations/sections';
import { sectionPath, webPath } from '@republica/deep-links';
import { redirect } from '@/i18n/navigation';

export const revalidate = 60;

type Result = Awaited<ReturnType<ReturnType<typeof serverApi>['documents']['get']>>;

/** Um só pedido por página (metadados e conteúdo). 404 da API → página 404. */
const getDocument = cache(async (locale: string, slug: string): Promise<Result | null> => {
  try {
    return await (await authedApi(locale)).documents.get(slug);
  } catch (error) {
    if (error instanceof ApiClientError && error.code === 'NOT_FOUND') notFound();
    return null;
  }
});

/** A página do documento, na organização dona dele (3B.8c). */
const pathOf = (d: { slug: string; organization: { slug: string } }) =>
  webPath({ kind: 'document', slug: d.slug, organization: d.organization.slug });

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/organizacoes/[slug]/documentos/[documento]'>): Promise<Metadata> {
  const { locale, documento: slug } = await params;
  const document = await getDocument(locale, slug);
  if (!document) return {};
  return {
    title: document.title,
    description: document.description,
    alternates: pageAlternates(pathOf(document), locale, { translations: false }),
  };
}

export default async function DocumentPage({
  params,
}: PageProps<'/[locale]/organizacoes/[slug]/documentos/[documento]'>) {
  const { locale, slug: org, documento: slug } = await params;
  const organization = await requireSection(locale, org, 'documents');
  setRequestLocale(locale);
  const t = await getTranslations();
  const crumbs = [
    ...(await organizationCrumbs(organization, org)).crumbs,
    { label: t('documentsPage.title'), href: sectionPath('documents', org) },
  ];
  const d = await getDocument(locale, slug);

  if (!d) {
    return (
      <PageShell>
        <PageHeader title={t('documentsPage.title')} crumbs={crumbs} />
        <ErrorState message={t('states.error')} />
      </PageShell>
    );
  }

  // Aberto pela página de outra organização (ex.: uma ligação de antes da 3B.8c): vai para a dela.
  if (d.organization.slug !== org) redirect({ href: pathOf(d), locale });

  const versions = [...d.versions].sort((a, b) => b.version - a.version);
  const current = versions.find((v) => v.version === d.currentVersion);
  // A API só entrega ficheiros de documentos publicados, por ligação temporária.
  // Os internos (3B.8d) descarregam-se pela rota do site, que leva a sessão de quem pede.
  const fileUrl = (version: number) =>
    d.visibility === 'internal'
      ? `${pathOf(d)}/versoes/${version}/ficheiro`
      : documentFileUrl(config.publicApiUrl, d.slug, version, d.locale);
  const fileSize = (bytes: number) => formatFileSize(bytes, locale);

  return (
    <PageShell>
      <PageHeader title={d.title} intro={d.description} crumbs={[...crumbs, { label: d.title }]}>
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-caption text-fg-muted">
          <span className="font-semibold text-link">
            {t(`documentsPage.categories.${d.category}`)}
          </span>
          <InternalTag item={d} />
          <span>{t('documentsPage.version', { version: d.currentVersion })}</span>
        </p>
      </PageHeader>

      {current?.hasFile ? (
        <a
          href={fileUrl(current.version)}
          className={buttonVariants({ className: 'self-start' })}
          rel="nofollow"
        >
          <Download aria-hidden />
          {t('documentsPage.download')}
          {current.sizeBytes !== null && (
            <span className="font-normal">({fileSize(current.sizeBytes)})</span>
          )}
        </a>
      ) : (
        <p className="inline-flex items-center gap-2 self-start rounded-md bg-caution/10 px-3 py-2 text-body-sm text-fg">
          <FileClock aria-hidden className="size-4 text-caution" />
          {t('documentsPage.noFile')}
        </p>
      )}

      <Card className="p-5">
        <section aria-labelledby="sec-versions" className="flex flex-col gap-3">
          <h2 id="sec-versions" className="font-heading text-h5 text-fg">
            {t('documentsPage.versions')}
          </h2>
          <ol className="flex flex-col divide-y divide-line">
            {versions.map((v) => (
              <li key={v.version} className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0">
                <p className="flex flex-wrap items-center gap-x-3 text-body-sm font-semibold text-fg">
                  {t('documentsPage.version', { version: v.version })}
                  {v.version === d.currentVersion && (
                    <span className="rounded-full bg-positive/10 px-2 py-0.5 text-caption text-positive">
                      {t('documentsPage.current')}
                    </span>
                  )}
                  <time dateTime={v.createdAt} className="font-normal text-fg-muted">
                    {formatDate(v.createdAt, locale)}
                  </time>
                </p>
                {v.changeNote && <p className="text-body-sm text-fg-muted">{v.changeNote}</p>}
                {v.hasFile && (
                  <a
                    href={fileUrl(v.version)}
                    rel="nofollow"
                    className="inline-flex min-h-11 items-center gap-1 self-start text-body-sm font-semibold text-link underline underline-offset-2"
                  >
                    <Download aria-hidden className="size-4" />
                    {t('documentsPage.downloadVersion', {
                      n: v.version,
                      size: v.sizeBytes === null ? 'PDF' : fileSize(v.sizeBytes),
                    })}
                  </a>
                )}
              </li>
            ))}
          </ol>
        </section>
      </Card>

      {d.tags.length > 0 && (
        <section aria-labelledby="sec-tags" className="flex flex-col gap-2">
          <h2 id="sec-tags" className="font-heading text-h6 text-fg">
            {t('documentsPage.tags')}
          </h2>
          <ul className="flex flex-wrap gap-2">
            {d.tags.map((tag) => (
              <li
                key={tag}
                className="rounded-full bg-canvas-subtle px-3 py-1 text-caption text-fg"
              >
                {tag}
              </li>
            ))}
          </ul>
        </section>
      )}
    </PageShell>
  );
}
