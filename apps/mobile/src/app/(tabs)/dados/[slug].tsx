import { slugSchema } from '@republica/validation';
import { useLocalSearchParams } from 'expo-router';
import { useTranslations } from 'use-intl';
import { IndicatorDetail } from '@/components/observatory';
import { EmptyState, ErrorState, LoadingState } from '@/components/states';
import { isNotFound } from '@/lib/api';
import { useIndicator } from '@/lib/indicators';

/**
 * Um indicador (entrega 3.1d), também sem rede se já foi aberto. Abre por deep link
 * (`republica://dados/<slug>` e `https://republica.cv/dados/<slug>`): o slug é validado.
 */
export default function IndicatorScreen() {
  const t = useTranslations('observatory');
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const valid = slugSchema.safeParse(slug);
  const query = useIndicator(valid.data ?? '');
  if (!valid.success || isNotFound(query.error)) return <EmptyState message={t('empty')} />;
  if (query.isPending) return <LoadingState />;
  if (query.isError) {
    return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  }
  return <IndicatorDetail indicator={query.data.data} offlineSince={query.data.offlineSince} />;
}
