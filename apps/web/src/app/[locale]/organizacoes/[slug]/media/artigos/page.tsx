import { PostListPage, postListMetadata } from '@/components/content/post-pages';
import { requireSection } from '@/lib/organizations/sections';

export function generateMetadata({
  params,
}: PageProps<'/[locale]/organizacoes/[slug]/media/artigos'>) {
  return postListMetadata('article', params);
}

export default async function Page({
  params,
  searchParams,
}: PageProps<'/[locale]/organizacoes/[slug]/media/artigos'>) {
  const { locale, slug } = await params;
  await requireSection(locale, slug, 'news');
  return <PostListPage type="article" params={params} searchParams={searchParams} />;
}
