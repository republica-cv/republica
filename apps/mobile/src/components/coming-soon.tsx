import type { LucideIcon } from 'lucide-react-native';
import { View } from 'react-native';
import { useTranslations } from 'use-intl';
import { space, useTheme } from '@/theme';
import { Body, Heading } from './text';

/** Secção que ainda não existe na app: diz-se com clareza, sem ecrã vazio. */
export function ComingSoon({
  icon: Icon,
  message,
}: {
  icon: LucideIcon;
  message: 'agora' | 'search' | 'profile';
}) {
  const t = useTranslations('mobile.comingSoon');
  const { colors } = useTheme();
  return (
    <View
      style={{
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        padding: space[8],
        gap: space[3],
      }}
    >
      <Icon color={colors['accent-secondary']} size={40} aria-hidden />
      <Heading level="h5" style={{ textAlign: 'center' }}>
        {t('title')}
      </Heading>
      <Body muted style={{ textAlign: 'center' }}>
        {t(message)}
      </Body>
    </View>
  );
}
