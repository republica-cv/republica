import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { PollDetailScreen } from '@republica/management/components/poll-screens';
import { canSee } from '@/lib/access';
import { authedApi, getMe } from '@/lib/auth/server';
import { loadOr404 } from '@/lib/cms/load';
import { pollCommandAction, updatePollAction } from '@/lib/polls/actions';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.polls');
  return { title: t('title') };
}

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;

/**
 * Uma sondagem da plataforma (entrega 2.6b). Rascunho: editar, publicar ou apagar.
 * Publicada: só leitura, com "fechar agora" e os resultados depois de fechar.
 */
export default async function PollPage({ params, searchParams }: PageProps<'/sondagens/[id]'>) {
  const { id } = await params;
  const query = await searchParams;
  const me = await getMe();
  const allowed = me !== null && canSee(me.permissions, 'polls');
  const poll = allowed
    ? await loadOr404(async () => (await authedApi()).admin.polls.get(id))
    : null;
  return (
    <PollDetailScreen
      base="/sondagens"
      poll={poll}
      owner="platform"
      done={first(query.feito)}
      error={first(query.erro)}
      updateAction={updatePollAction}
      commandAction={pollCommandAction}
    />
  );
}
