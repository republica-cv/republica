import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { PollNewScreen } from '@republica/management/components/poll-screens';
import { canSee } from '@/lib/access';
import { getMe } from '@/lib/auth/server';
import { createPollAction } from '@/lib/polls/actions';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.polls');
  return { title: t('new') };
}

export default async function NewPollPage() {
  const me = await getMe();
  return (
    <PollNewScreen
      base="/sondagens"
      allowed={me !== null && canSee(me.permissions, 'polls')}
      owner="platform"
      action={createPollAction}
    />
  );
}
