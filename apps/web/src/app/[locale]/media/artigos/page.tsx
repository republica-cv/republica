import { PostListPage, postListMetadata } from '@/components/content/post-pages';

export function generateMetadata({ params }: PageProps<'/[locale]/media/artigos'>) {
  return postListMetadata('article', params);
}

export default function Page({ params, searchParams }: PageProps<'/[locale]/media/artigos'>) {
  return <PostListPage type="article" params={params} searchParams={searchParams} />;
}
