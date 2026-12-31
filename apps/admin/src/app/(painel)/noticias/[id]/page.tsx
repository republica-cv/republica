import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import {
  EditorPage,
  readNotice,
  StatusPanel,
} from '@republica/management/components/content-editor';
import { PostForm } from '@republica/management/components/post-form';
import { authedApi, getMe } from '@/lib/auth/server';
import { transitionAction, updatePostAction } from '@/lib/cms/actions';
import { loadOr404, publicUrl } from '@/lib/cms/load';
import { CONTENT_PATHS } from '@/lib/cms/paths';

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
      back={CONTENT_PATHS.posts}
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
          action={transitionAction}
        />
      }
    >
      <PostForm post={post} initialFields={notice.fields} action={updatePostAction} />
    </EditorPage>
  );
}
