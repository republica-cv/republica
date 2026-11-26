import { slugSchema } from '@republica/validation';
import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useTranslations } from 'use-intl';
import { AGORA_KEY, DebateDetail } from '@/components/agora';
import { EmptyState, ErrorState, LoadingState } from '@/components/states';
import { isNotFound, useApi } from '@/lib/api';
import { useSession } from '@/lib/session';

/**
 * Um debate da Ágora (entrega 2.8c). Também abre por deep link e pelas notificações
 * (`republica://agora/debates/<slug>`): o slug é validado antes de qualquer pedido.
 */
export default function DebateScreen() {
  const t = useTranslations('agora.debates');
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const valid = slugSchema.safeParse(slug);
  const api = useApi();
  const { status } = useSession();
  const query = useQuery({
    queryKey: [...AGORA_KEY, 'debate', slug, status],
    queryFn: () => api.debates.get(valid.data ?? ''),
    enabled: valid.success,
  });

  if (!valid.success || isNotFound(query.error)) return <EmptyState message={t('notFound')} />;
  if (query.isPending) return <LoadingState />;
  if (query.isError) {
    return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  }
  // A chave muda com o debate: o estado de apoiar e seguir recomeça do servidor.
  return <DebateDetail key={query.dataUpdatedAt} debate={query.data} />;
}
