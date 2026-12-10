import { useEffect, useState } from 'react';
import { AccessibilityInfo, StyleSheet, Text, TextInput, View } from 'react-native';
import Chip from '../components/Chip';
import SegmentedControl from '../components/SegmentedControl';
import { colors, radii, spacing, typography } from '../theme';
import { MAX_PRODUCT_LENGTH, parseRate, RATE_UNITS, type PreEmergentRateUnit } from './preEmergent';

/** The pre-emergent rows' values, as the form holds them. */
export interface PreEmergentFormState {
  product: string;
  /** The rate as typed; empty means none. */
  rateText: string;
  unit: PreEmergentRateUnit;
  /** Undefined until answered. */
  wateredIn: boolean | undefined;
}

export const RATE_ERROR = 'Enter a rate like 0.37';

/** True when the rate field holds text that is not a usable rate (blocks Save). */
export function rateInvalid(rateText: string): boolean {
  return rateText.trim() !== '' && parseRate(rateText) === null;
}

/**
 * Whether to show the error line. Text that is still on its way to a rate
 * (`0`, `0.`, `.`, `0.0`) is not flagged while the field has focus, so typing
 * `0.37` never flashes the line; once the field is left it is.
 */
export function showRateError(rateText: string, focused: boolean): boolean {
  if (!rateInvalid(rateText)) return false;
  const typing = /^0*\.?0*$/.test(rateText.trim());
  return !(typing && focused);
}

const WATERED_IN = [
  { value: 'yes', label: 'Yes' },
  { value: 'no', label: 'No' },
] as const;

type Props = {
  value: PreEmergentFormState;
  onChange: (next: PreEmergentFormState) => void;
  disabled?: boolean;
};

/**
 * The pre-emergent rows of the optional details card (docs/design/
 * pre-emergent.md, Save mow): Product, Rate with its unit chips, and Watered
 * in. All optional. The first row has no rule above it: it sits under the
 * card's eyebrow. Save mow and Mow edit both use it.
 */
export default function PreEmergentFields({ value, onChange, disabled = false }: Props) {
  const set = (patch: Partial<PreEmergentFormState>) => onChange({ ...value, ...patch });
  const [rateFocused, setRateFocused] = useState(false);
  const invalid = showRateError(value.rateText, rateFocused);
  // VoiceOver does not read a live region on iOS: say the line once when it appears.
  useEffect(() => {
    if (invalid) AccessibilityInfo.announceForAccessibility(RATE_ERROR);
  }, [invalid]);
  const watered = value.wateredIn === undefined ? undefined : value.wateredIn ? 'yes' : 'no';

  return (
    <>
      <View style={[styles.row, styles.stacked]}>
        <Text style={styles.rowLabel}>Product</Text>
        <TextInput
          style={styles.input}
          value={value.product}
          onChangeText={(product) => set({ product })}
          placeholder="Name on the bag"
          placeholderTextColor={colors.textMuted}
          maxLength={MAX_PRODUCT_LENGTH}
          autoCapitalize="words"
          autoCorrect={false}
          returnKeyType="done"
          editable={!disabled}
          accessibilityLabel="Product"
        />
      </View>

      <View style={[styles.row, styles.rowRule, styles.stacked]}>
        <Text style={styles.rowLabel}>Rate</Text>
        <TextInput
          style={[styles.input, styles.rateInput]}
          value={value.rateText}
          onChangeText={(rateText) => set({ rateText })}
          onFocus={() => setRateFocused(true)}
          onBlur={() => setRateFocused(false)}
          placeholder="0.0"
          placeholderTextColor={colors.textMuted}
          keyboardType="decimal-pad"
          editable={!disabled}
          accessibilityLabel="Rate"
          accessibilityHint={invalid ? RATE_ERROR : undefined}
        />
        {invalid && (
          <Text style={styles.error} testID="rate-error">
            {RATE_ERROR}
          </Text>
        )}
        <View style={styles.units}>
          <View style={styles.chips} accessibilityLabel="Rate unit">
            {RATE_UNITS.map((unit) => (
              <Chip
                key={unit.value}
                label={unit.label}
                selected={unit.value === value.unit}
                onPress={() => set({ unit: unit.value })}
                disabled={disabled}
                accessibilityLabel={`${unit.label} per 1,000 square feet`}
              />
            ))}
          </View>
          <Text style={styles.caption}>per 1,000 sq ft</Text>
        </View>
      </View>

      <View style={[styles.row, styles.rowRule, styles.stacked]}>
        <Text style={styles.rowLabel}>Watered in</Text>
        <SegmentedControl
          options={WATERED_IN}
          value={watered}
          onChange={(next) => set({ wateredIn: next === undefined ? undefined : next === 'yes' })}
          clearable
          disabled={disabled}
          accessibilityLabel="Watered in"
        />
      </View>
    </>
  );
}

const ROW_PADDING = 14;

const styles = StyleSheet.create({
  row: { paddingVertical: ROW_PADDING },
  rowRule: {
    borderTopWidth: 1,
    borderTopColor: colors.hairlineOnSurface,
  },
  stacked: { gap: spacing.md },
  rowLabel: { fontSize: typography.body, color: colors.ink },
  input: {
    height: 47,
    paddingHorizontal: 14,
    borderRadius: radii.md,
    backgroundColor: colors.background,
    fontSize: typography.body,
    color: colors.ink,
  },
  rateInput: { fontVariant: ['tabular-nums'] },
  // The one inline error on these forms: it blocks Save until fixed.
  error: { fontSize: typography.bodySmall, color: colors.destructive, marginTop: -spacing.xs },
  units: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.md },
  chips: { flexDirection: 'row', gap: spacing.sm },
  caption: { fontSize: typography.bodySmall, color: colors.textSecondary },
});
