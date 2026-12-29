import { PostDetailPage, postDetailMetadata } from '@/components/content/post-pages';
import { requireSection } from '@/lib/organizations/sections';

export const revalidate = 60;

type Props = PageProps<'/[locale]/organizacoes/[slug]/media/noticias/[noticia]'>;

/** A publicação, sem a organização (o conteúdo ainda não diz de que organização é). */
const postParams = async (params: Props['params']) => {
  const { locale, noticia } = await params;
  return { locale, slug: noticia };
};

export function generateMetadata({ params }: Props) {
  return postDetailMetadata(postParams(params));
}

export default async function Page({ params }: Props) {
  const { locale, slug } = await params;
  await requireSection(locale, slug, 'news');
  return <PostDetailPage type="news" params={postParams(params)} />;
}
