import { useCallback } from 'react';
import { Platform, StyleSheet, Text, TextInput, View } from 'react-native';
import DateTimePicker, {
  type DateTimePickerChangeEvent,
} from '@react-native-community/datetimepicker';
import { formatDateField, formatTimeField, parseDateTimeField } from './datetimeField';
import { colors, radii, spacing, typography } from '../theme';

/** Vertical padding of a row in the form cards. Shared with the screens' own rows. */
export const WHEN_ROW_PADDING = 14;

type Props = {
  /** 'YYYY-MM-DD', local time. */
  dateField: string;
  /** 'HH:MM' (24-hour), local time. */
  timeField: string;
  /** Whole minutes as typed. Empty while the user has not entered one. */
  minutesField: string;
  onDateField: (value: string) => void;
  onTimeField: (value: string) => void;
  onMinutesField: (value: string) => void;
  /** The pickers' value while the fields do not parse (never expected). */
  fallbackMs: number;
  /** `Mow` or `Leaf cleanup`, for the VoiceOver labels. */
  noun: string;
  disabled?: boolean;
  /** The latest date the date picker offers (a past mow cannot be in the future). */
  maximumDate?: Date;
};

/**
 * The date, start time, and duration rows of a `WHEN` card: Mow edit, and
 * Save mow when a session is logged by hand. The pickers write into the same
 * 'YYYY-MM-DD' / 'HH:MM' strings the screens validate with parseDateTimeField,
 * so the stored format never depends on the picker. The first row has no rule
 * above it: it sits under the card's eyebrow.
 */
export default function WhenFields({
  dateField,
  timeField,
  minutesField,
  onDateField,
  onTimeField,
  onMinutesField,
  fallbackMs,
  noun,
  disabled = false,
  maximumDate,
}: Props) {
  // Date mode only touches the date part; time mode only the time part.
  // onValueChange fires only on an actual selection, so `selected` is present.
  const onValueChangeDate = useCallback(
    (_event: DateTimePickerChangeEvent, selected: Date) => {
      onDateField(formatDateField(selected.getTime()));
    },
    [onDateField],
  );
  const onValueChangeTime = useCallback(
    (_event: DateTimePickerChangeEvent, selected: Date) => {
      onTimeField(formatTimeField(selected.getTime()));
    },
    [onTimeField],
  );

  const pickerValue = new Date(parseDateTimeField(dateField, timeField) ?? fallbackMs);

  return (
    <>
      <View style={styles.inline}>
        <Text style={styles.rowLabel}>Date</Text>
        <DateTimePicker
          value={pickerValue}
          mode="date"
          display={Platform.OS === 'ios' ? 'compact' : 'default'}
          onValueChange={onValueChangeDate}
          maximumDate={maximumDate}
          disabled={disabled}
          testID="mow-date-picker"
          accessibilityLabel={`${noun} date`}
        />
      </View>

      <View style={[styles.inline, styles.rowRule]}>
        <Text style={styles.rowLabel}>Start time</Text>
        <DateTimePicker
          value={pickerValue}
          mode="time"
          display={Platform.OS === 'ios' ? 'compact' : 'default'}
          onValueChange={onValueChangeTime}
          disabled={disabled}
          testID="mow-time-picker"
          accessibilityLabel={`${noun} start time`}
        />
      </View>

      <View style={[styles.inline, styles.rowRule]}>
        <Text style={styles.rowLabel}>Duration</Text>
        <View style={styles.minutes}>
          <TextInput
            style={styles.minutesInput}
            value={minutesField}
            onChangeText={onMinutesField}
            keyboardType="number-pad"
            placeholder="40"
            placeholderTextColor={colors.textMuted}
            editable={!disabled}
            selectTextOnFocus
            accessibilityLabel={`${noun} duration in minutes`}
          />
          <Text style={styles.minutesUnit}>min</Text>
        </View>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  rowRule: {
    borderTopWidth: 1,
    borderTopColor: colors.hairlineOnSurface,
  },
  inline: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    // Compact pickers and the minutes field are taller than a line of text.
    paddingVertical: WHEN_ROW_PADDING - 4,
    minHeight: 52,
  },
  rowLabel: { fontSize: typography.body, color: colors.ink },
  minutes: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  minutesInput: {
    minWidth: 64,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.md,
    backgroundColor: colors.background,
    fontSize: typography.body,
    fontWeight: '600',
    color: colors.ink,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  minutesUnit: { fontSize: typography.body, color: colors.textSecondary },
});
