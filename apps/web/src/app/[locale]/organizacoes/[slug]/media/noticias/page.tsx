import { PostListPage, postListMetadata } from '@/components/content/post-pages';
import { requireSection } from '@/lib/organizations/sections';

export function generateMetadata({
  params,
}: PageProps<'/[locale]/organizacoes/[slug]/media/noticias'>) {
  return postListMetadata('news', params);
}

export default async function Page({
  params,
  searchParams,
}: PageProps<'/[locale]/organizacoes/[slug]/media/noticias'>) {
  const { locale, slug } = await params;
  await requireSection(locale, slug, 'news');
  return <PostListPage type="news" params={params} searchParams={searchParams} />;
}
