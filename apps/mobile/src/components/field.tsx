import { useId } from 'react';
import { TextInput, View, type TextInputProps } from 'react-native';
import { fonts, radius, space, textStyle, touchMin, useTheme } from '@/theme';
import { Body } from './text';

/**
 * Campo de texto com rótulo visível, ajuda e erro anunciados pelos leitores de ecrã
 * (o erro também muda a borda, nunca só a cor).
 */
export function Field({
  label,
  hint,
  error,
  ...input
}: TextInputProps & { label: string; hint?: string | undefined; error?: string | undefined }) {
  const { colors } = useTheme();
  const id = useId();
  const description = [error, hint].filter(Boolean).join('. ');
  return (
    <View style={{ gap: space[1] }}>
      <Body strong nativeID={id}>
        {label}
      </Body>
      <TextInput
        accessibilityLabel={label}
        accessibilityLabelledBy={id}
        accessibilityHint={description || undefined}
        placeholderTextColor={colors['text-secondary']}
        style={[
          {
            minHeight: touchMin,
            borderWidth: error ? 2 : 1,
            borderColor: error ? colors.danger : colors.border,
            borderRadius: radius.md,
            paddingHorizontal: space[3],
            backgroundColor: colors.surface,
            color: colors['text-primary'],
            fontFamily: fonts.body,
          },
          textStyle('body'),
        ]}
        {...input}
      />
      {hint && !error && (
        <Body size="caption" muted>
          {hint}
        </Body>
      )}
      {error && (
        <Body size="caption" accessibilityLiveRegion="polite" style={{ color: colors.danger }}>
          {error}
        </Body>
      )}
    </View>
  );
}
