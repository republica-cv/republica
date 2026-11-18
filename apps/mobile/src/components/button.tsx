import { Pressable, type PressableProps } from 'react-native';
import { radius, space, touchMin, useTheme } from '@/theme';
import { Body } from './text';

/** Botão com área de toque mínima de 44 pt e estado acessível. */
export function Button({
  label,
  variant = 'primary',
  ...props
}: Omit<PressableProps, 'children'> & { label: string; variant?: 'primary' | 'secondary' }) {
  const { colors } = useTheme();
  const primary = variant === 'primary';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: Boolean(props.disabled) }}
      style={({ pressed }) => ({
        minHeight: touchMin,
        paddingHorizontal: space[4],
        borderRadius: radius.md,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: primary
          ? pressed
            ? colors['accent-hover']
            : colors.accent
          : 'transparent',
        borderWidth: primary ? 0 : 1,
        borderColor: colors.border,
        opacity: props.disabled ? 0.5 : 1,
      })}
      {...props}
    >
      <Body strong style={{ color: primary ? colors['text-on-accent'] : colors['text-primary'] }}>
        {label}
      </Body>
    </Pressable>
  );
}
