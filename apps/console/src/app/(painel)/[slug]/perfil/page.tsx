import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { ProfileForm } from '@/components/profile-form';
import { SymbolForm } from '@/components/symbol-form';
import { removeSymbolAction, updateProfileAction, uploadSymbolAction } from '@/lib/console/actions';
import { canManage, isWritable, loadOrganization } from '@/lib/console/load';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('console.profile');
  return { title: t('title') };
}

/** Perfil público da organização: só a direção (`organization:manage`). */
export default async function ProfilePage({ params }: PageProps<'/[slug]/perfil'>) {
  const org = await loadOrganization((await params).slug);
  if (!org) return null; // o layout já mostra o erro
  if (!canManage(org)) notFound();
  const t = await getTranslations('console.profile');
  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h1 className="font-heading text-h2 text-fg">{t('title')}</h1>
        <p className="text-body text-fg-muted">{t('intro')}</p>
      </header>
      <SymbolForm
        slug={org.slug}
        name={org.name}
        version={org.symbolVersion}
        readOnly={!isWritable(org)}
        upload={uploadSymbolAction}
        remove={removeSymbolAction}
      />
      <ProfileForm org={org} action={updateProfileAction} readOnly={!isWritable(org)} />
    </div>
  );
}
