import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { EditorPage } from '@/components/editor/page';
import { PostForm } from '@/components/editor/post-form';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.editor.new');
  return { title: t('posts') };
}

export default async function NewPostPage() {
  const t = await getTranslations('admin.editor.new');
  return (
    <EditorPage section="posts" title={t('posts')}>
      <PostForm post={null} />
    </EditorPage>
  );
}
