import { Fragment } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, spacing, typography } from '../theme';

export type StatCell = {
  value: string | number;
  label: string;
  /**
   * Render the value in `textMuted`: a gated stat's placeholder. Always pair it
   * with an unlock hint under the row; a muted value never stands alone.
   */
  muted?: boolean;
  /** What VoiceOver reads, when `value label` would read badly (e.g. `cal`). */
  a11yLabel?: string;
};

type Props = {
  /**
   * 1 to 4 cells (a lone cell only when a screen's other stats have no data
   * yet, e.g. Mow saved with no lawn). The row is data-driven: to omit a
   * stat, leave its cell out of the array (never pass an empty value).
   */
  cells: StatCell[];
  /** What the row sits on; picks the divider token. Default `surface` (in a card). */
  on?: 'surface' | 'ground';
  /** Value font size. Default `typography.statValue`. */
  valueSize?: number;
  style?: StyleProp<ViewStyle>;
};

const DIVIDER_HEIGHT = 34;

/** Equal-width stat cells split by short vertical rules. */
export default function StatRow({
  cells,
  on = 'surface',
  valueSize = typography.statValue,
  style,
}: Props) {
  if (__DEV__ && (cells.length < 1 || cells.length > 4)) {
    console.warn(`[StatRow] expected 1 to 4 cells, got ${cells.length}`);
  }
  const dividerColor = on === 'ground' ? colors.hairlineOnGround : colors.hairlineOnSurface;
  return (
    <View style={[styles.row, style]}>
      {cells.map((cell, i) => (
        <Fragment key={cell.label}>
          {i > 0 && (
            <View
              testID="stat-row-divider"
              style={[styles.divider, { backgroundColor: dividerColor }]}
            />
          )}
          <View
            style={styles.cell}
            accessible
            accessibilityLabel={cell.a11yLabel ?? `${cell.value} ${cell.label}`}
          >
            <Text
              style={[styles.value, { fontSize: valueSize }, cell.muted && styles.valueMuted]}
              numberOfLines={1}
              adjustsFontSizeToFit
            >
              {cell.value}
            </Text>
            <Text style={styles.label} numberOfLines={1}>
              {cell.label}
            </Text>
          </View>
        </Fragment>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  cell: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: spacing.xs,
    gap: 2,
  },
  divider: {
    width: 1,
    height: DIVIDER_HEIGHT,
  },
  value: {
    fontWeight: '600',
    color: colors.ink,
    fontVariant: ['tabular-nums'],
  },
  valueMuted: { color: colors.textMuted },
  label: {
    fontSize: typography.caption,
    color: colors.textSecondary,
  },
});
