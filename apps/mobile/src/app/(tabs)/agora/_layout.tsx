import { Stack } from 'expo-router';
import { useTranslations } from 'use-intl';
import { fonts, useTheme } from '@/theme';

/** Pilha da tab Ágora: sondagens e consultas → uma consulta (gesto de voltar nativo). */
export default function AgoraLayout() {
  const t = useTranslations('mobile.tabs');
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
      <Stack.Screen name="index" options={{ title: t('agora') }} />
      <Stack.Screen name="consultas/[id]" options={{ title: '' }} />
    </Stack>
  );
}
