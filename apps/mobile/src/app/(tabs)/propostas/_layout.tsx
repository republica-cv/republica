import { Stack } from 'expo-router';
import { useTranslations } from 'use-intl';
import { fonts, useTheme } from '@/theme';

/** Pilha da tab Propostas: lista → detalhe (com gesto de voltar nativo). */
export default function ProposalsLayout() {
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
      <Stack.Screen name="index" options={{ title: t('proposals') }} />
      <Stack.Screen name="[slug]" options={{ title: '' }} />
    </Stack>
  );
}
