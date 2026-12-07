import { Stack } from 'expo-router';
import { useTranslations } from 'use-intl';
import { fonts, useTheme } from '@/theme';

/**
 * Pilha da tab Ágora: debates, sondagens e consultas → um debate, um grupo, uma consulta
 * (gesto de voltar nativo).
 */
export default function AgoraLayout() {
  const t = useTranslations('mobile.tabs');
  const tAgora = useTranslations('agora');
  const tAgenda = useTranslations('agenda');
  const tVolunteering = useTranslations('volunteering');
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
      <Stack.Screen name="debates/[slug]" options={{ title: tAgora('debates.title') }} />
      <Stack.Screen name="debates/novo" options={{ title: tAgora('form.title') }} />
      <Stack.Screen name="grupos/index" options={{ title: tAgora('groups.title') }} />
      <Stack.Screen name="grupos/[slug]" options={{ title: tAgora('groups.title') }} />
      <Stack.Screen name="grupos/novo" options={{ title: tAgora('form.createGroupTitle') }} />
      <Stack.Screen name="eventos/[slug]" options={{ title: tAgenda('title') }} />
      <Stack.Screen name="voluntariado/[slug]" options={{ title: tVolunteering('title') }} />
    </Stack>
  );
}
