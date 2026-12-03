import { Alert, Pressable, StyleSheet, Text } from 'react-native';
import { colors, typography } from '../theme';
import { formatHoc, HOC_DEFAULT, HOC_MAX, HOC_MIN, stepHoc } from './hoc';
import { HOC_GUIDANCE_BODY, HOC_GUIDANCE_TITLE } from './hocGuidance';
import StepperField from './StepperField';

type Props = {
  /** Current height of cut in inches, or undefined when unset. */
  value: number | undefined;
  /** Set a new HOC, or clear it back to unset with `undefined`. */
  onChange: (value: number | undefined) => void;
  disabled?: boolean;
};

const INFO_SIZE = 18;

/**
 * Height-of-cut row. Skippable by design: when unset it shows an outline `Set`
 * pill; once set it becomes a -/+ stepper over the 0.5" to 4.5" range in 0.25"
 * steps, with a Clear action to return to unset. Value logic lives in hoc.ts;
 * this is presentation only.
 */
export default function HocField({ value, onChange, disabled = false }: Props) {
  const isSet = typeof value === 'number';
  const current = isSet ? (value as number) : HOC_DEFAULT;

  return (
    <StepperField
      label="Height of cut"
      noun="height of cut"
      // Info affordance: fixed cut-height guidance via the app's existing dialog
      // pattern (Alert). Reads only: it never touches value/onChange, so it
      // cannot disrupt the stepper or last-value seeding.
      labelAccessory={
        <Pressable
          onPress={() => Alert.alert(HOC_GUIDANCE_TITLE, HOC_GUIDANCE_BODY)}
          accessibilityRole="button"
          accessibilityLabel="About height of cut"
          hitSlop={12}
          style={({ pressed }) => [styles.info, pressed && styles.pressed]}
        >
          <Text style={styles.infoGlyph}>i</Text>
        </Pressable>
      }
      valueText={isSet ? formatHoc(current) : undefined}
      valueAccessibilityLabel={`Height of cut ${formatHoc(current)}`}
      addLabel="Set"
      addAccessibilityLabel="Set height of cut"
      onAdd={() => onChange(HOC_DEFAULT)}
      onDecrease={() => onChange(stepHoc(current, -1))}
      onIncrease={() => onChange(stepHoc(current, 1))}
      onClear={() => onChange(undefined)}
      canDecrease={current > HOC_MIN}
      canIncrease={current < HOC_MAX}
      disabled={disabled}
    />
  );
}

const styles = StyleSheet.create({
  info: {
    width: INFO_SIZE,
    height: INFO_SIZE,
    borderRadius: INFO_SIZE / 2,
    borderWidth: 1,
    borderColor: colors.outline,
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoGlyph: {
    fontSize: typography.footnote,
    lineHeight: typography.footnote + 2,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  pressed: { opacity: 0.7 },
});
