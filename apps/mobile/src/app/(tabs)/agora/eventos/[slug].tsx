import { slugSchema } from '@republica/validation';
import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useTranslations } from 'use-intl';
import { EventDetail } from '@/components/agenda';
import { EmptyState, ErrorState, LoadingState } from '@/components/states';
import { isNotFound, useApi } from '@/lib/api';
import { AGENDA_KEY } from '@/lib/events';
import { useSession } from '@/lib/session';

/**
 * Um evento da agenda (entrega 2.9c). Também abre por deep link e pelas notificações
 * (`republica://agora/eventos/<slug>`): o slug é validado antes de qualquer pedido.
 */
export default function EventScreen() {
  const t = useTranslations('agenda');
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const valid = slugSchema.safeParse(slug);
  const api = useApi();
  const { status } = useSession();
  const query = useQuery({
    queryKey: [...AGENDA_KEY, 'event', slug, status],
    queryFn: () => api.events.get(valid.data ?? ''),
    enabled: valid.success,
  });

  if (!valid.success || isNotFound(query.error)) return <EmptyState message={t('notFound')} />;
  if (query.isPending) return <LoadingState />;
  if (query.isError) {
    return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  }
  return <EventDetail key={query.dataUpdatedAt} event={query.data} />;
}
