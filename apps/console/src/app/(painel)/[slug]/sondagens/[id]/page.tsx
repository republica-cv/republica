import { PollDetailScreen } from '@republica/management/components/poll-screens';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { authedApi } from '@/lib/auth/server';
import { canManagePolls, isWritable, loadOrganization } from '@/lib/console/load';
import { pollCommandAction, updatePollAction } from '@/lib/console/participation';
import { loadOr404 } from '@/lib/console/participation-load';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.polls');
  return { title: t('title') };
}

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;

/** Uma sondagem da organização: rascunho (editar, publicar, apagar) ou publicada (só leitura). */
export default async function PollPage({
  params,
  searchParams,
}: PageProps<'/[slug]/sondagens/[id]'>) {
  const { slug, id } = await params;
  const org = await loadOrganization(slug);
  if (!org) return null;
  if (!canManagePolls(org)) notFound();
  const query = await searchParams;
  const poll = await loadOr404(async () => (await authedApi()).console.polls(org.slug).get(id));
  return (
    <PollDetailScreen
      base={`/${org.slug}/sondagens`}
      poll={poll}
      owner="organization"
      done={first(query.feito)}
      error={first(query.erro)}
      updateAction={updatePollAction}
      commandAction={pollCommandAction}
      hidden={{ slug: org.slug }}
      writable={isWritable(org)}
    />
  );
}
