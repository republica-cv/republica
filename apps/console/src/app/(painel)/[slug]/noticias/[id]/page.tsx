import {
  EditorPage,
  readNotice,
  StatusPanel,
} from '@republica/management/components/content-editor';
import { PostForm } from '@republica/management/components/post-form';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { authedApi } from '@/lib/auth/server';
import { transitionAction, updatePostAction } from '@/lib/console/content';
import { publicContentUrl } from '@/lib/console/content-load';
import { contentPaths } from '@/lib/console/content-paths';
import { canManagePosts, loadOrganization } from '@/lib/console/load';
import { loadOr404 } from '@/lib/console/participation-load';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.editor.edit');
  return { title: t('posts') };
}

/** Uma notícia ou artigo da organização: editar, rever, publicar e arquivar. */
export default async function EditPostPage({
  params,
  searchParams,
}: PageProps<'/[slug]/noticias/[id]'>) {
  const { slug, id } = await params;
  const org = await loadOrganization(slug);
  if (!org) return null;
  if (!canManagePosts(org)) notFound();
  const api = (await authedApi()).console.cms(org.slug);
  const [post, notice] = await Promise.all([
    loadOr404(() => api.posts.get(id)),
    readNotice(await searchParams),
  ]);
  const hidden = { organization: org.slug };
  return (
    <EditorPage
      back={contentPaths(org.slug).posts}
      title={post.title}
      notice={notice}
      publicHref={publicContentUrl(org.slug).post(post)}
      aside={
        <StatusPanel
          section="posts"
          id={post.id}
          status={post.status}
          version={post.version}
          permissions={org.permissions}
          action={transitionAction}
          hidden={hidden}
        />
      }
    >
      <PostForm
        post={post}
        initialFields={notice.fields}
        action={updatePostAction}
        hidden={hidden}
      />
    </EditorPage>
  );
}
