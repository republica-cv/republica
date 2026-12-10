import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { access, first, NoAccess, UnitPage } from '@/components/territory-admin';
import { authedApi, getMe } from '@/lib/auth/server';
import { loadOr404 } from '@/lib/cms/load';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.territory');
  return { title: t('title') };
}

/**
 * Um núcleo no painel (entrega 3.3c): editar, publicar, arquivar e apagar o rascunho nunca
 * publicado. Fora do meu território, a API responde 404.
 */
export default async function ChapterPage({ params, searchParams }: PageProps<'/territorio/[id]'>) {
  const { id } = await params;
  const query = await searchParams;
  const me = await getMe();
  if (!me || !access(me, 'chapter')) return <NoAccess kind="chapter" me={me} />;
  const unit = await loadOr404(async () => (await authedApi()).admin.chapters.get(id));
  return (
    <UnitPage
      kind="chapter"
      me={me}
      unit={unit}
      done={first(query.feito)}
      error={first(query.erro)}
    />
  );
}
