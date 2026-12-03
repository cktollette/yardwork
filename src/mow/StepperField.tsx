import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radii, spacing, typography } from '../theme';

type Props = {
  /** Row label, e.g. "Height of cut". */
  label: string;
  /** Lowercase noun for the accessibility labels, e.g. "height of cut". */
  noun: string;
  /** Optional control placed right after the label (the HOC info affordance). */
  labelAccessory?: ReactNode;
  /** The value as shown between the stepper buttons; undefined means unset. */
  valueText: string | undefined;
  /** Spoken value, e.g. `Height of cut 2.5"`. */
  valueAccessibilityLabel?: string;
  /** Label of the outline pill shown while unset (`Set`, `Add`). */
  addLabel: string;
  /** Spoken label of that pill, e.g. "Set height of cut". */
  addAccessibilityLabel: string;
  onAdd: () => void;
  onDecrease: () => void;
  onIncrease: () => void;
  onClear: () => void;
  canDecrease: boolean;
  canIncrease: boolean;
  disabled?: boolean;
};

const STEPPER_SIZE = 36;

/**
 * One optional numeric row: the label on the left and, on the right, an outline
 * pill while the value is unset or a round stepper with a `Clear` action once
 * it is set. Presentation only; HocField and BagsField own the value rules.
 * The row wraps the controls under the label when they do not fit (small
 * phones, large Dynamic Type) instead of clipping.
 */
export default function StepperField({
  label,
  noun,
  labelAccessory,
  valueText,
  valueAccessibilityLabel,
  addLabel,
  addAccessibilityLabel,
  onAdd,
  onDecrease,
  onIncrease,
  onClear,
  canDecrease,
  canIncrease,
  disabled = false,
}: Props) {
  const isSet = valueText !== undefined;
  const decreaseDisabled = disabled || !canDecrease;
  const increaseDisabled = disabled || !canIncrease;

  return (
    <View style={styles.row}>
      <View style={styles.labelGroup}>
        <Text style={styles.label}>{label}</Text>
        {labelAccessory}
      </View>

      {isSet ? (
        <View style={styles.controls}>
          <Pressable
            onPress={onClear}
            disabled={disabled}
            accessibilityRole="button"
            accessibilityLabel={`Clear ${noun}`}
            hitSlop={8}
            style={({ pressed }) => [styles.clear, pressed && styles.pressed]}
          >
            <Text style={styles.clearLabel}>Clear</Text>
          </Pressable>

          <Pressable
            onPress={onDecrease}
            disabled={decreaseDisabled}
            accessibilityRole="button"
            accessibilityLabel={`Decrease ${noun}`}
            hitSlop={4}
            style={({ pressed }) => [
              styles.stepper,
              pressed && styles.pressed,
              decreaseDisabled && styles.stepperDisabled,
            ]}
          >
            <Text style={styles.stepperLabel}>-</Text>
          </Pressable>

          <Text style={styles.value} accessibilityLabel={valueAccessibilityLabel}>
            {valueText}
          </Text>

          <Pressable
            onPress={onIncrease}
            disabled={increaseDisabled}
            accessibilityRole="button"
            accessibilityLabel={`Increase ${noun}`}
            hitSlop={4}
            style={({ pressed }) => [
              styles.stepper,
              pressed && styles.pressed,
              increaseDisabled && styles.stepperDisabled,
            ]}
          >
            <Text style={styles.stepperLabel}>+</Text>
          </Pressable>
        </View>
      ) : (
        <Pressable
          onPress={onAdd}
          disabled={disabled}
          accessibilityRole="button"
          accessibilityLabel={addAccessibilityLabel}
          hitSlop={10}
          style={({ pressed }) => [styles.addPill, pressed && styles.pressed]}
        >
          <Text style={styles.addLabel}>{addLabel}</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: spacing.sm,
    rowGap: spacing.sm,
    minHeight: STEPPER_SIZE,
  },
  labelGroup: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  label: { fontSize: typography.body, color: colors.ink },
  controls: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  stepper: {
    width: STEPPER_SIZE,
    height: STEPPER_SIZE,
    borderRadius: STEPPER_SIZE / 2,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperDisabled: { opacity: 0.4 },
  stepperLabel: {
    fontSize: typography.titleLarge,
    lineHeight: typography.titleLarge + 4,
    fontWeight: '500',
    color: colors.ink,
  },
  value: {
    minWidth: 52,
    textAlign: 'center',
    fontSize: typography.body,
    fontWeight: '600',
    color: colors.ink,
    fontVariant: ['tabular-nums'],
  },
  clear: { paddingHorizontal: spacing.sm, paddingVertical: spacing.xs },
  clearLabel: { fontSize: typography.caption, color: colors.textSecondary, fontWeight: '500' },
  addPill: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.outline,
  },
  addLabel: { fontSize: typography.pillAction, fontWeight: '500', color: colors.ink },
  pressed: { opacity: 0.7 },
});
