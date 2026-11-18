import { Text, type TextProps } from 'react-native';
import { fonts, textStyle, useTheme } from '@/theme';

/**
 * Texto com a tipografia da marca. O tamanho acompanha a preferência do sistema
 * (Dynamic Type / tamanho de letra do Android): nunca se desliga o `allowFontScaling`.
 */
type Props = TextProps & { muted?: boolean };

/** Título de secção ou de ecrã (anunciado como cabeçalho pelos leitores de ecrã). */
export function Heading({
  level = 'h5',
  style,
  ...props
}: Props & { level?: 'h3' | 'h4' | 'h5' | 'h6' }) {
  const { colors } = useTheme();
  return (
    <Text
      accessibilityRole="header"
      style={[
        { fontFamily: fonts.heading, color: colors['text-primary'] },
        textStyle(level),
        style,
      ]}
      {...props}
    />
  );
}

/** Título editorial (Cormorant), como o hero da web. */
export function Editorial({ style, ...props }: Props) {
  const { colors } = useTheme();
  return (
    <Text
      accessibilityRole="header"
      style={[
        { fontFamily: fonts.editorial, color: colors['text-primary'] },
        textStyle('h3'),
        style,
      ]}
      {...props}
    />
  );
}

export function Body({
  size = 'body',
  strong,
  muted,
  style,
  ...props
}: Props & { size?: 'body-lg' | 'body' | 'body-sm' | 'caption'; strong?: boolean }) {
  const { colors } = useTheme();
  return (
    <Text
      style={[
        {
          fontFamily: strong ? fonts.bodyStrong : fonts.body,
          color: muted ? colors['text-secondary'] : colors['text-primary'],
        },
        textStyle(size),
        style,
      ]}
      {...props}
    />
  );
}
