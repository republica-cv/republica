import { CONTENT_STATUSES } from '@republica/validation';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { ListPage, readListQuery } from '@republica/management/components/list-page';
import { authedApi, getMe } from '@/lib/auth/server';
import { documentRows } from '@republica/management/cms/rows';
import { CONTENT_PATHS } from '@/lib/cms/paths';

const PAGE_SIZE = 20;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.nav');
  return { title: t('documents') };
}

export default async function DocumentsPage({ searchParams }: PageProps<'/documentos'>) {
  const query = readListQuery(await searchParams, CONTENT_STATUSES);
  const t = await getTranslations();
  const me = await getMe();
  const result = await (
    await authedApi()
  ).cms.documents
    .list({
      status: query.status,
      mine: query.mine || undefined,
      cursor: query.cursor,
      limit: PAGE_SIZE,
    })
    .then(async (page) => ({
      ok: true as const,
      rows: await documentRows(page.data, CONTENT_PATHS),
      nextCursor: page.nextCursor,
    }))
    .catch(() => ({ ok: false as const }));

  return (
    <ListPage
      title={t('admin.nav.documents')}
      path="/documentos"
      query={query}
      statuses={CONTENT_STATUSES.map((s) => ({ value: s, label: t(`admin.status.${s}`) }))}
      result={result}
      newItem={
        me?.permissions.includes('document:create')
          ? { href: '/documentos/nova', label: t('admin.editor.new.documents') }
          : undefined
      }
    />
  );
}
