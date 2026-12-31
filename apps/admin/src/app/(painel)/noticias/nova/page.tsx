import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { EditorPage } from '@republica/management/components/content-editor';
import { PostForm } from '@republica/management/components/post-form';
import { createPostAction } from '@/lib/cms/actions';
import { CONTENT_PATHS } from '@/lib/cms/paths';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.editor.new');
  return { title: t('posts') };
}

export default async function NewPostPage() {
  const t = await getTranslations('admin.editor.new');
  return (
    <EditorPage back={CONTENT_PATHS.posts} title={t('posts')}>
      <PostForm post={null} action={createPostAction} />
    </EditorPage>
  );
}
