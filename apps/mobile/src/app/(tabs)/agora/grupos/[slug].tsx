import { slugSchema } from '@republica/validation';
import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useTranslations } from 'use-intl';
import { AGORA_KEY, GroupDetail } from '@/components/agora';
import { EmptyState, ErrorState, LoadingState } from '@/components/states';
import { isNotFound, useApi } from '@/lib/api';
import { useSession } from '@/lib/session';

/**
 * Um grupo da Ágora (entrega 2.8c). Também abre por deep link e pelas notificações
 * (`republica://agora/grupos/<slug>`): o slug é validado antes de qualquer pedido.
 */
export default function GroupScreen() {
  const t = useTranslations('agora.groups');
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const valid = slugSchema.safeParse(slug);
  const api = useApi();
  const { status } = useSession();
  const query = useQuery({
    queryKey: [...AGORA_KEY, 'group', slug, status],
    queryFn: () => api.groups.get(valid.data ?? ''),
    enabled: valid.success,
  });

  if (!valid.success || isNotFound(query.error)) return <EmptyState message={t('notFound')} />;
  if (query.isPending) return <LoadingState />;
  if (query.isError) {
    return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  }
  return <GroupDetail key={query.dataUpdatedAt} group={query.data} />;
}
