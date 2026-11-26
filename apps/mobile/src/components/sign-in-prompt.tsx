import { useRouter } from 'expo-router';
import { View } from 'react-native';
import { useTranslations } from 'use-intl';
import { space } from '@/theme';
import { Button } from './button';
import { Body } from './text';

/** Ecrã que exige sessão: explica porquê e leva ao Perfil para entrar. */
export function SignInPrompt({ message }: { message: string }) {
  const t = useTranslations('agora');
  const router = useRouter();
  return (
    <View style={{ padding: space[6], gap: space[4], alignItems: 'center' }}>
      <Body style={{ textAlign: 'center' }}>{message}</Body>
      <Button label={t('signIn')} onPress={() => router.push('/perfil')} />
    </View>
  );
}
