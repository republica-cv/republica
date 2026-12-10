import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { first, isStatus, UnitListPage } from '@/components/territory-admin';
import { authedApi, getMe } from '@/lib/auth/server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.territory');
  return { title: t('title') };
}

/**
 * Território no painel (entrega 3.3c): os núcleos do meu território (a coordenação regional
 * só vê as suas ilhas). Só com `territory:manage` (a API volta a verificar cada pedido).
 */
export default async function ChaptersPage({ searchParams }: PageProps<'/territorio'>) {
  const query = await searchParams;
  const estado = first(query.estado);
  const status = isStatus(estado) ? estado : undefined;
  return (
    <UnitListPage
      kind="chapter"
      me={await getMe()}
      status={status}
      load={async () =>
        (await authedApi()).admin.chapters.list(status ? { status } : {}).catch(() => null)
      }
      done={first(query.feito)}
      error={first(query.erro)}
    />
  );
}
