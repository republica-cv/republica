import { Stack } from 'expo-router';
import { useTranslations } from 'use-intl';
import { fonts, useTheme } from '@/theme';

/** Território (entrega 3.3d): território → ilha → núcleo (gesto de voltar nativo). */
export default function TerritoryLayout() {
  const t = useTranslations('territory');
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
      <Stack.Screen name="[ilha]" options={{ title: t('title') }} />
      <Stack.Screen name="nucleos/[slug]" options={{ title: t('chapter') }} />
    </Stack>
  );
}
