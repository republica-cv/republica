import { CircleAlert, Inbox, WifiOff } from 'lucide-react-native';
import { ActivityIndicator, View } from 'react-native';
import { useTranslations } from 'use-intl';
import { isNetworkError } from '@/lib/api';
import { space, useTheme } from '@/theme';
import { Button } from './button';
import { Body } from './text';

/**
 * Estados de um conteúdo carregado da API (CLAUDE.md: loading, erro, vazio, offline).
 * Sem rede, diz-se isso mesmo (e não "erro"), com a opção de tentar de novo.
 */
export function LoadingState() {
  const t = useTranslations('states');
  const { colors } = useTheme();
  return (
    <View style={{ padding: space[8], alignItems: 'center', gap: space[3] }}>
      <ActivityIndicator color={colors['accent-secondary']} accessibilityLabel={t('loading')} />
    </View>
  );
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const t = useTranslations();
  const { colors } = useTheme();
  const offline = isNetworkError(error);
  const Icon = offline ? WifiOff : CircleAlert;
  return (
    <View
      accessibilityRole="alert"
      style={{ padding: space[6], alignItems: 'center', gap: space[3] }}
    >
      <Icon color={colors['text-secondary']} size={28} aria-hidden />
      <Body muted style={{ textAlign: 'center' }}>
        {offline ? t('mobile.offline') : t('states.error')}
      </Body>
      {onRetry && <Button label={t('states.retry')} variant="secondary" onPress={onRetry} />}
    </View>
  );
}

export function EmptyState({ message }: { message?: string }) {
  const t = useTranslations('states');
  const { colors } = useTheme();
  return (
    <View style={{ padding: space[6], alignItems: 'center', gap: space[3] }}>
      <Inbox color={colors['text-secondary']} size={28} aria-hidden />
      <Body muted style={{ textAlign: 'center' }}>
        {message ?? t('empty')}
      </Body>
    </View>
  );
}
