import { View } from 'react-native';
import { useTranslations } from 'use-intl';
import { config } from '@/lib/config';
import { space, useTheme } from '@/theme';
import { Body } from './text';

/** Fora de produção, os conteúdos são de demonstração e isso diz-se sempre (CLAUDE.md). */
export function DemoBanner() {
  const t = useTranslations('demo');
  const { colors } = useTheme();
  if (config.isProduction) return null;
  return (
    <View
      style={{
        backgroundColor: colors['bg-secondary'],
        borderColor: colors.warning,
        borderLeftWidth: 4,
        padding: space[3],
      }}
    >
      <Body size="caption">{t('banner')}</Body>
    </View>
  );
}
