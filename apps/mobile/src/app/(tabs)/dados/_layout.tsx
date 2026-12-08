import { Stack } from 'expo-router';
import { useTranslations } from 'use-intl';
import { fonts, useTheme } from '@/theme';

/** Observatório (entrega 3.1d): lista → indicador (gesto de voltar nativo). */
export default function ObservatoryLayout() {
  const t = useTranslations('observatory');
  const { colors } = useTheme();
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.surface },
        headerTitleStyle: { fontFamily: fonts.heading, color: colors['text-primary'] },
        headerTintColor: colors['accent-secondary'],
        headerShadowVisible: false,
        contentStyle: { backgroundColor: colors['bg-primary'] },
      }}
    >
      <Stack.Screen name="index" options={{ title: t('title') }} />
      <Stack.Screen name="[slug]" options={{ title: t('title') }} />
    </Stack>
  );
}
