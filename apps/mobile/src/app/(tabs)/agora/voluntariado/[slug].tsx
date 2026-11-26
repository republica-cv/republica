import { slugSchema } from '@republica/validation';
import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useTranslations } from 'use-intl';
import { EmptyState, ErrorState, LoadingState } from '@/components/states';
import { OpportunityDetail, VOLUNTEERING_KEY } from '@/components/volunteering';
import { isNotFound, useApi } from '@/lib/api';
import { useSession } from '@/lib/session';

/**
 * Uma oportunidade de voluntariado (entrega 2.10c). Também abre por deep link e pelas
 * notificações (`republica://agora/voluntariado/<slug>`): o slug é validado antes do pedido.
 */
export default function OpportunityScreen() {
  const t = useTranslations('volunteering');
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const valid = slugSchema.safeParse(slug);
  const api = useApi();
  const { status } = useSession();
  const query = useQuery({
    queryKey: [...VOLUNTEERING_KEY, 'opportunity', slug, status],
    queryFn: () => api.volunteering.get(valid.data ?? ''),
    enabled: valid.success,
  });

  if (!valid.success || isNotFound(query.error)) return <EmptyState message={t('notFound')} />;
  if (query.isPending) return <LoadingState />;
  if (query.isError) {
    return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  }
  return <OpportunityDetail key={query.dataUpdatedAt} opportunity={query.data} />;
}
