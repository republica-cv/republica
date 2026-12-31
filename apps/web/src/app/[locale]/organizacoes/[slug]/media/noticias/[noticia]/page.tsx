import { PostDetailPage, postDetailMetadata } from '@/components/content/post-pages';
import { requireSection } from '@/lib/organizations/sections';

export const revalidate = 60;

type Props = PageProps<'/[locale]/organizacoes/[slug]/media/noticias/[noticia]'>;

/** A publicação e a organização da rota (a página leva à organização dona, se for outra). */
const postParams = async (params: Props['params']) => {
  const { locale, slug, noticia } = await params;
  return { locale, organization: slug, slug: noticia };
};

export function generateMetadata({ params }: Props) {
  return postDetailMetadata(postParams(params));
}

export default async function Page({ params }: Props) {
  const { locale, slug } = await params;
  await requireSection(locale, slug, 'news');
  return <PostDetailPage type="news" params={postParams(params)} />;
}
