import { StyleSheet, View } from 'react-native';
import { spacing } from '../theme';
import Chip from './Chip';

type Props<T extends string> = {
  /** The selectable values; each is used as its own label. */
  options: readonly T[];
  /** The currently selected value, or undefined when nothing is selected. */
  selected: T | undefined;
  /**
   * Called with the new selection. When `clearable`, tapping the selected chip
   * calls back with `undefined` (deselect); otherwise a tap always selects.
   */
  onChange: (value: T | undefined) => void;
  /** Allow tapping the selected chip to clear it. Default false. */
  clearable?: boolean;
  disabled?: boolean;
  /** Per-chip accessibility label; defaults to the value itself. */
  accessibilityLabel?: (value: T) => string;
};

/**
 * A wrap-around row of single-select chips: the one-tap picker used for
 * equipment brands and zone grass types. Optional `clearable` makes the
 * selected chip tappable to deselect (for optional fields). Pure presentation;
 * the caller owns the selected value. Each chip is the shared Chip, so filled
 * means chosen here as everywhere else.
 */
export default function ChipRow<T extends string>({
  options,
  selected,
  onChange,
  clearable = false,
  disabled,
  accessibilityLabel,
}: Props<T>) {
  return (
    <View style={styles.chips}>
      {options.map((option) => {
        const isSelected = option === selected;
        return (
          <Chip
            key={option}
            label={option}
            selected={isSelected}
            onPress={() => onChange(clearable && isSelected ? undefined : option)}
            disabled={disabled}
            accessibilityLabel={accessibilityLabel ? accessibilityLabel(option) : option}
          />
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
