import { documentRows } from '@republica/management/cms/rows';
import { ListPage, readListQuery } from '@republica/management/components/list-page';
import { CONTENT_STATUSES } from '@republica/validation';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { authedApi } from '@/lib/auth/server';
import { contentPaths } from '@/lib/console/content-paths';
import { canManageDocuments, isWritable, loadOrganization } from '@/lib/console/load';

const PAGE_SIZE = 20;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('console.nav');
  return { title: t('documents') };
}

/** Documentos da organização (3B.8c-2), com as versões e os PDFs: a direção e os editores. */
export default async function DocumentsPage({
  params,
  searchParams,
}: PageProps<'/[slug]/documentos'>) {
  const org = await loadOrganization((await params).slug);
  if (!org) return null; // o layout já mostra o erro
  if (!canManageDocuments(org)) notFound();
  const query = readListQuery(await searchParams, CONTENT_STATUSES);
  const t = await getTranslations();
  const paths = contentPaths(org.slug);
  const result = await (
    await authedApi()
  ).console
    .cms(org.slug)
    .documents.list({
      status: query.status,
      mine: query.mine || undefined,
      cursor: query.cursor,
      limit: PAGE_SIZE,
    })
    .then(async (page) => ({
      ok: true as const,
      rows: await documentRows(page.data, paths),
      nextCursor: page.nextCursor,
    }))
    .catch(() => ({ ok: false as const }));

  return (
    <ListPage
      title={t('console.nav.documents')}
      path={paths.documents}
      query={query}
      statuses={CONTENT_STATUSES.map((s) => ({ value: s, label: t(`admin.status.${s}`) }))}
      result={result}
      newItem={
        isWritable(org)
          ? { href: `${paths.documents}/nova`, label: t('admin.editor.new.documents') }
          : undefined
      }
    />
  );
}
