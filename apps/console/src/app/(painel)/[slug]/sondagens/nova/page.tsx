import { ErrorState } from '@republica/ui';
import { PollNewScreen } from '@republica/management/components/poll-screens';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { canManagePolls, isWritable, loadOrganization } from '@/lib/console/load';
import { createPollAction } from '@/lib/console/participation';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.polls');
  return { title: t('new') };
}

/** Nova sondagem da organização: quem responde e quem a vê escolhem-se aqui (3B.7). */
export default async function NewPollPage({ params }: PageProps<'/[slug]/sondagens/nova'>) {
  const org = await loadOrganization((await params).slug);
  if (!org) return null;
  if (!canManagePolls(org)) notFound();
  if (!isWritable(org)) {
    const te = await getTranslations('admin.editor.errors');
    return <ErrorState message={te('readOnly')} />;
  }
  return (
    <PollNewScreen
      base={`/${org.slug}/sondagens`}
      allowed
      owner="organization"
      action={createPollAction}
      hidden={{ slug: org.slug }}
    />
  );
}
