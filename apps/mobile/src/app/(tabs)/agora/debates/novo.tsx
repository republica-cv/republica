import { slugSchema } from '@republica/validation';
import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useTranslations } from 'use-intl';
import { AGORA_KEY, NewDebateForm } from '@/components/agora';
import { SignInPrompt } from '@/components/sign-in-prompt';
import { EmptyState, ErrorState, LoadingState } from '@/components/states';
import { isNotFound, useApi } from '@/lib/api';
import { useSession } from '@/lib/session';

/**
 * Abrir um debate (2.8c): qualquer conta. Vindo de um grupo (`?grupo=`), o debate fica
 * nesse grupo, se a pessoa fizer parte dele (a API confirma).
 */
export default function NewDebateScreen() {
  const t = useTranslations('agora');
  const { grupo } = useLocalSearchParams<{ grupo?: string }>();
  const group = slugSchema.safeParse(grupo);
  const api = useApi();
  const { status } = useSession();
  const query = useQuery({
    queryKey: [...AGORA_KEY, 'group', grupo, status],
    queryFn: () => api.groups.get(group.data ?? ''),
    enabled: group.success && status === 'signedIn',
  });

  if (status !== 'signedIn') return <SignInPrompt message={t('debate.signInToAct')} />;
  if (!group.success) return <NewDebateForm group={null} />;
  if (isNotFound(query.error)) return <EmptyState message={t('groups.notFound')} />;
  if (query.isPending) return <LoadingState />;
  if (query.isError) {
    return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  }
  if (!query.data.me?.member) {
    return <EmptyState message={t('errors.notMember')} />;
  }
  return <NewDebateForm group={{ id: query.data.id, name: query.data.name }} />;
}
