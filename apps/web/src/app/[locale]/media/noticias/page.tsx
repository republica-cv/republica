import { PostListPage, postListMetadata } from '@/components/content/post-pages';

export function generateMetadata({ params }: PageProps<'/[locale]/media/noticias'>) {
  return postListMetadata('news', params);
}

export default function Page({ params, searchParams }: PageProps<'/[locale]/media/noticias'>) {
  return <PostListPage type="news" params={params} searchParams={searchParams} />;
}
