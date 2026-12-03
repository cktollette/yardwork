import { Pressable, StyleSheet, Text } from 'react-native';
import { colors, radii, spacing, typography } from '../theme';

export type ButtonVariant = 'primary' | 'secondary' | 'text' | 'pill' | 'destructive';

type Props = {
  label: string;
  onPress: () => void;
  variant: ButtonVariant;
  disabled?: boolean;
  fullWidth?: boolean;
};

/** Variants on the redesign shape (height 50, radius `radii.md`, 16 semibold). */
const REDESIGNED: ReadonlySet<ButtonVariant> = new Set(['primary', 'secondary', 'text']);

/**
 * Shared action button.
 *
 * Redesign variants (docs/design/redesign.md), all 50 tall with a 10 radius:
 * - primary:   `primary` fill, white label; pressed swaps to primaryPressed.
 *              One per screen.
 * - secondary: `surface` fill with a 1px `outline` edge, ink label.
 * - text:      no fill, textSecondary label.
 *
 * Legacy variants, kept on the old pill shape until their screens migrate:
 * - destructive: filled warmed red; pressed dims.
 * - pill:        neutral text-only pill (retired in favor of `text`).
 */
export default function Button({
  label,
  onPress,
  variant,
  disabled = false,
  fullWidth = false,
}: Props) {
  const redesigned = REDESIGNED.has(variant);
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      style={({ pressed }) => [
        redesigned ? styles.base : styles.legacyBase,
        fullWidth && styles.fullWidth,
        variant === 'primary' && styles.primary,
        variant === 'secondary' && styles.secondary,
        variant === 'destructive' && styles.destructive,
        pressed && variant === 'primary' && styles.primaryPressed,
        pressed && variant !== 'primary' && styles.pressedDim,
        disabled && styles.disabled,
      ]}
    >
      <Text
        style={[
          redesigned ? styles.label : styles.legacyLabel,
          variant === 'secondary' && styles.secondaryLabel,
          variant === 'text' && styles.textLabel,
          variant === 'pill' && styles.pillLabel,
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    height: 50,
    paddingHorizontal: spacing.xl,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  legacyBase: {
    paddingVertical: spacing.lg,
    paddingHorizontal: spacing.xl,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fullWidth: { alignSelf: 'stretch' },
  primary: { backgroundColor: colors.primary },
  primaryPressed: { backgroundColor: colors.primaryPressed },
  secondary: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.outline,
  },
  destructive: { backgroundColor: colors.destructive },
  pressedDim: { opacity: 0.7 },
  disabled: { opacity: 0.5 },
  label: {
    color: colors.textOnColor,
    fontSize: typography.body,
    fontWeight: '600',
  },
  secondaryLabel: { color: colors.ink },
  textLabel: { color: colors.textSecondary },
  legacyLabel: {
    color: colors.textOnColor,
    fontSize: typography.title,
    fontWeight: '600',
  },
  pillLabel: {
    color: colors.textSecondary,
    fontSize: typography.body,
    fontWeight: '500',
  },
});
