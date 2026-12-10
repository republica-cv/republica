import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { access, first, NoAccess, UnitPage } from '@/components/territory-admin';
import { authedApi, getMe } from '@/lib/auth/server';
import { loadOr404 } from '@/lib/cms/load';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.territory');
  return { title: t('tabs.community') };
}

/** Uma comunidade da diáspora no painel (entrega 3.3c): só a equipa nacional. */
export default async function CommunityPage({
  params,
  searchParams,
}: PageProps<'/territorio/comunidades/[id]'>) {
  const { id } = await params;
  const query = await searchParams;
  const me = await getMe();
  if (!me || !access(me, 'community')) return <NoAccess kind="community" me={me} />;
  const unit = await loadOr404(async () => (await authedApi()).admin.communities.get(id));
  return (
    <UnitPage
      kind="community"
      me={me}
      unit={unit}
      done={first(query.feito)}
      error={first(query.erro)}
    />
  );
}
