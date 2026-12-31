import { postRows } from '@republica/management/cms/rows';
import { ListPage, readListQuery } from '@republica/management/components/list-page';
import { CONTENT_STATUSES } from '@republica/validation';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { authedApi } from '@/lib/auth/server';
import { contentPaths } from '@/lib/console/content-paths';
import { canManagePosts, isWritable, loadOrganization } from '@/lib/console/load';

const PAGE_SIZE = 20;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('console.nav');
  return { title: t('posts') };
}

/** Notícias e artigos da organização (3B.8c-2): a direção e os editores. */
export default async function PostsPage({ params, searchParams }: PageProps<'/[slug]/noticias'>) {
  const org = await loadOrganization((await params).slug);
  if (!org) return null; // o layout já mostra o erro
  if (!canManagePosts(org)) notFound();
  const query = readListQuery(await searchParams, CONTENT_STATUSES);
  const t = await getTranslations();
  const paths = contentPaths(org.slug);
  const result = await (
    await authedApi()
  ).console
    .cms(org.slug)
    .posts.list({
      status: query.status,
      mine: query.mine || undefined,
      cursor: query.cursor,
      limit: PAGE_SIZE,
    })
    .then(async (page) => ({
      ok: true as const,
      rows: await postRows(page.data, paths),
      nextCursor: page.nextCursor,
    }))
    .catch(() => ({ ok: false as const }));

  return (
    <ListPage
      title={t('console.nav.posts')}
      path={paths.posts}
      query={query}
      statuses={CONTENT_STATUSES.map((s) => ({ value: s, label: t(`admin.status.${s}`) }))}
      result={result}
      newItem={
        isWritable(org)
          ? { href: `${paths.posts}/nova`, label: t('admin.editor.new.posts') }
          : undefined
      }
    />
  );
}
