import { PostDetailPage, postDetailMetadata } from '@/components/content/post-pages';
import { requireSection } from '@/lib/organizations/sections';

export const revalidate = 60;

type Props = PageProps<'/[locale]/organizacoes/[slug]/media/artigos/[artigo]'>;

/** A publicação e a organização da rota (a página leva à organização dona, se for outra). */
const postParams = async (params: Props['params']) => {
  const { locale, slug, artigo } = await params;
  return { locale, organization: slug, slug: artigo };
};

export function generateMetadata({ params }: Props) {
  return postDetailMetadata(postParams(params));
}

export default async function Page({ params }: Props) {
  const { locale, slug } = await params;
  await requireSection(locale, slug, 'news');
  return <PostDetailPage type="article" params={postParams(params)} />;
}
