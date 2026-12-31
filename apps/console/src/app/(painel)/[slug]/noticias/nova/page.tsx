import { EditorPage } from '@republica/management/components/content-editor';
import { PostForm } from '@republica/management/components/post-form';
import { ErrorState } from '@republica/ui';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { createPostAction } from '@/lib/console/content';
import { contentPaths } from '@/lib/console/content-paths';
import { canManagePosts, isWritable, loadOrganization } from '@/lib/console/load';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.editor.new');
  return { title: t('posts') };
}

/** Nova notícia ou artigo da organização (fica em rascunho). */
export default async function NewPostPage({ params }: PageProps<'/[slug]/noticias/nova'>) {
  const org = await loadOrganization((await params).slug);
  if (!org) return null;
  if (!canManagePosts(org)) notFound();
  if (!isWritable(org)) {
    const te = await getTranslations('admin.editor.errors');
    return <ErrorState message={te('readOnly')} />;
  }
  const t = await getTranslations('admin.editor.new');
  return (
    <EditorPage back={contentPaths(org.slug).posts} title={t('posts')}>
      <PostForm post={null} action={createPostAction} hidden={{ organization: org.slug }} />
    </EditorPage>
  );
}
