import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { first, isStatus, UnitListPage } from '@/components/territory-admin';
import { authedApi, getMe } from '@/lib/auth/server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.territory');
  return { title: t('tabs.community') };
}

/** Comunidades da diáspora no painel (entrega 3.3c): só a equipa nacional. */
export default async function CommunitiesPage({
  searchParams,
}: PageProps<'/territorio/comunidades'>) {
  const query = await searchParams;
  const estado = first(query.estado);
  const status = isStatus(estado) ? estado : undefined;
  return (
    <UnitListPage
      kind="community"
      me={await getMe()}
      status={status}
      load={async () =>
        (await authedApi()).admin.communities.list(status ? { status } : {}).catch(() => null)
      }
      done={first(query.feito)}
      error={first(query.erro)}
    />
  );
}
