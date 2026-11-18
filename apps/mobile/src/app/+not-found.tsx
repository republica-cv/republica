import { Link } from 'expo-router';
import { View } from 'react-native';
import { useTranslations } from 'use-intl';
import { Button } from '@/components/button';
import { Body, Heading } from '@/components/text';
import { space } from '@/theme';

/** Deep link ou endereço inexistente. */
export default function NotFoundScreen() {
  const t = useTranslations('notFound');
  return (
    <View
      style={{
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        padding: space[8],
        gap: space[4],
      }}
    >
      <Heading level="h4">{t('title')}</Heading>
      <Body muted style={{ textAlign: 'center' }}>
        {t('body')}
      </Body>
      <Link href="/" asChild>
        <Button label={t('back')} />
      </Link>
    </View>
  );
}
