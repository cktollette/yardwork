import { Pressable, StyleSheet, Text, type StyleProp, type ViewStyle } from 'react-native';
import { colors, radii, typography } from '../theme';

type Props = {
  label: string;
  selected: boolean;
  onPress: () => void;
  disabled?: boolean;
  /**
   * `button` (default) reports `selected`: right for a single-select row.
   * `checkbox` reports `checked`: right for multi-select chips (tools, zones),
   * where each chip toggles on its own.
   */
  role?: 'button' | 'checkbox';
  /** Defaults to the label. */
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
};

/**
 * Selectable chip: the one control for tools, zones, brands, and hardiness
 * zones. Filled means chosen (`primary` fill, white text); unselected is the
 * outline style. An outline Pill carries information and is never pressed;
 * this is the pressable counterpart.
 */
export default function Chip({
  label,
  selected,
  onPress,
  disabled = false,
  role = 'button',
  accessibilityLabel,
  style,
}: Props) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole={role}
      accessibilityState={
        role === 'checkbox' ? { checked: selected, disabled } : { selected, disabled }
      }
      accessibilityLabel={accessibilityLabel ?? label}
      style={({ pressed }) => [
        styles.chip,
        selected && styles.chipSelected,
        pressed && styles.pressed,
        disabled && styles.disabled,
        style,
      ]}
    >
      <Text style={[styles.label, selected && styles.labelSelected]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.outline,
  },
  chipSelected: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  pressed: { opacity: 0.7 },
  disabled: { opacity: 0.5 },
  label: {
    fontSize: typography.chip,
    fontWeight: '500',
    color: colors.ink,
  },
  labelSelected: { color: colors.textOnColor },
});
