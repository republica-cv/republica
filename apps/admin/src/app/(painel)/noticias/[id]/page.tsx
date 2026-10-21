import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { EditorPage, readNotice, StatusPanel } from '@/components/editor/page';
import { PostForm } from '@/components/editor/post-form';
import { authedApi, getMe } from '@/lib/auth/server';
import { loadOr404, publicUrl } from '@/lib/cms/load';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.editor.edit');
  return { title: t('posts') };
}

export default async function EditPostPage({ params, searchParams }: PageProps<'/noticias/[id]'>) {
  const { id } = await params;
  const api = await authedApi();
  const [post, me, notice] = await Promise.all([
    loadOr404(() => api.cms.posts.get(id)),
    getMe(),
    readNotice(await searchParams),
  ]);
  return (
    <EditorPage
      section="posts"
      title={post.title}
      notice={notice}
      publicHref={publicUrl.post(post)}
      aside={
        <StatusPanel
          section="posts"
          id={post.id}
          status={post.status}
          version={post.version}
          permissions={me?.permissions ?? []}
        />
      }
    >
      <PostForm post={post} initialFields={notice.fields} />
    </EditorPage>
  );
}
