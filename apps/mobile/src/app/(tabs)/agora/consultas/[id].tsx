import { idSchema } from '@republica/validation';
import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useTranslations } from 'use-intl';
import { ConsultationDetail } from '@/components/consultations';
import { EmptyState, ErrorState, LoadingState } from '@/components/states';
import { isNotFound, useApi } from '@/lib/api';
import { CONSULTATIONS_KEY } from '@/lib/consultations';
import { useSession } from '@/lib/session';

/**
 * Uma consulta (entrega 2.7c). Também abre por deep link
 * (`republica://agora/consultas/<id>`): o id é validado antes de qualquer pedido.
 */
export default function ConsultationScreen() {
  const t = useTranslations('consultations');
  const { id } = useLocalSearchParams<{ id: string }>();
  const valid = idSchema.safeParse(id);
  const api = useApi();
  const { status } = useSession();
  const query = useQuery({
    queryKey: [...CONSULTATIONS_KEY, 'detail', id, status],
    queryFn: () => api.consultations.get(valid.data ?? ''),
    enabled: valid.success,
  });

  if (!valid.success || isNotFound(query.error)) return <EmptyState message={t('error')} />;
  if (query.isPending) return <LoadingState />;
  if (query.isError) {
    return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  }
  return <ConsultationDetail c={query.data} />;
}
