import { PostDetailPage, postDetailMetadata } from '@/components/content/post-pages';

export const revalidate = 60;

export function generateMetadata({ params }: PageProps<'/[locale]/media/noticias/[slug]'>) {
  return postDetailMetadata(params);
}

export default function Page({ params }: PageProps<'/[locale]/media/noticias/[slug]'>) {
  return <PostDetailPage type="news" params={params} />;
}
