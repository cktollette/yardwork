import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radii, typography } from '../theme';

export type SegmentOption<T extends string> = {
  value: T;
  /** The full label: read by VoiceOver, and drawn unless `segmentLabel` is set. */
  label: string;
  /** A shorter label drawn in the segment when the full one does not fit. */
  segmentLabel?: string;
};

type Props<T extends string> = {
  options: readonly SegmentOption<T>[];
  /** The selected value, or undefined when nothing is selected yet. */
  value: T | undefined;
  /** Called with the pressed value, or undefined when a `clearable` choice is tapped again. */
  onChange: (value: T | undefined) => void;
  /** Tapping the chosen segment clears it (an optional field). Default false. */
  clearable?: boolean;
  disabled?: boolean;
  /** Labels the group for assistive tech, e.g. "Power source". */
  accessibilityLabel?: string;
};

const HEIGHT = 40;
const TROUGH_PADDING = 3;

/**
 * Segmented control (docs/design/redesign.md, Shared components): a `background`
 * trough, radius 10, padding 3, 40 tall; equal-width segments on one line,
 * never wrapping; the selected segment is `surface`, radius 8, semibold.
 * Used for equipment type, power source, and drive type.
 */
export default function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  clearable = false,
  disabled = false,
  accessibilityLabel,
}: Props<T>) {
  return (
    <View
      style={[styles.trough, disabled && styles.disabled]}
      accessibilityRole="radiogroup"
      accessibilityLabel={accessibilityLabel}
    >
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            onPress={() => onChange(selected && clearable ? undefined : option.value)}
            disabled={disabled}
            accessibilityRole="radio"
            accessibilityState={{ selected, disabled }}
            accessibilityLabel={option.label}
            accessibilityHint={selected && clearable ? 'Double tap to clear the choice' : undefined}
            style={({ pressed }) => [
              styles.segment,
              selected && styles.segmentSelected,
              pressed && styles.pressed,
            ]}
          >
            <Text
              style={[styles.label, selected && styles.labelSelected]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.85}
            >
              {option.segmentLabel ?? option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  trough: {
    flexDirection: 'row',
    height: HEIGHT,
    padding: TROUGH_PADDING,
    borderRadius: radii.md,
    backgroundColor: colors.background,
  },
  segment: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    borderRadius: 8,
  },
  segmentSelected: { backgroundColor: colors.surface },
  pressed: { opacity: 0.7 },
  disabled: { opacity: 0.5 },
  label: {
    fontSize: typography.segmentLabel,
    fontWeight: '500',
    color: colors.ink,
  },
  labelSelected: { fontWeight: '600' },
});
