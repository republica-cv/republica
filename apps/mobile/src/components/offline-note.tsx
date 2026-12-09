import { WifiOff } from 'lucide-react-native';
import { View } from 'react-native';
import { space, useTheme } from '@/theme';
import { Body } from './text';

/** Sem rede: o que se vê é a cópia guardada no dispositivo (o texto diz de quando). */
export function OfflineNote({ message }: { message: string | null }) {
  const { colors } = useTheme();
  if (!message) return null;
  return (
    <View
      accessibilityRole="alert"
      style={{ flexDirection: 'row', gap: space[2], alignItems: 'center' }}
    >
      <WifiOff color={colors['text-secondary']} size={18} aria-hidden />
      <Body size="body-sm" muted style={{ flex: 1 }}>
        {message}
      </Body>
    </View>
  );
}
