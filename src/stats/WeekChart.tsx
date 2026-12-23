import { StyleSheet, Text, View } from 'react-native';
import { colors, typography } from '../theme';
import { barHeights, formatWeekMinutes, formatWeekStart, type ChartWeek } from './weeklyChart';

type Props = {
  /** Oldest week first, the current week last (weeklyMinutes). */
  weeks: ChartWeek[];
  /**
   * The right axis label and the spoken name of the last bar. Default `This
   * week`; the Yard Report names the month's last day (`Nov 30`).
   */
  endLabel?: string;
};

/** Geometry from the redesign spec (Statistics, chart card). */
export const CHART_HEIGHT = 96;
const BAR_GAP = 6;
const BAR_RADIUS = 4;
const BAR_MIN_HEIGHT = 6;
const STUB_HEIGHT = 3;

/**
 * Minutes per week as twelve bars: the current week in `primary`, earlier
 * weeks in the lighter `chartBarPast`, and a week with nothing logged as a
 * short `track` stub. One series, so no legend and no gridlines.
 *
 * The bars are flex cells, not SVG: they fill whatever width the card gives
 * them with no measuring pass, and the 4 px rounded tops stay 4 px at any
 * width (a stretched viewBox would squash them).
 */
export default function WeekChart({ weeks, endLabel = 'This week' }: Props) {
  if (weeks.length === 0) return null;
  const heights = barHeights(weeks, CHART_HEIGHT, BAR_MIN_HEIGHT);
  const thisWeek = weeks[weeks.length - 1];
  const active = weeks.filter((w) => w.minutes > 0).length;
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={`Minutes per week for the last ${weeks.length} weeks. ${active} of ${
        weeks.length
      } weeks have time logged. ${endLabel}: ${formatWeekMinutes(thisWeek.minutes)}.`}
      testID="week-chart"
    >
      <View style={styles.bars}>
        {weeks.map((week, i) =>
          heights[i] > 0 ? (
            <View
              key={week.weekIndex}
              testID={week.current ? 'week-bar-current' : 'week-bar'}
              style={[
                styles.bar,
                { height: heights[i] },
                week.current ? styles.barCurrent : styles.barPast,
              ]}
            />
          ) : (
            <View key={week.weekIndex} testID="week-stub" style={styles.stub} />
          ),
        )}
      </View>
      <View style={styles.axis}>
        <Text style={styles.axisLabel}>{formatWeekStart(weeks[0].startMs)}</Text>
        <Text style={styles.axisLabel}>{endLabel}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bars: {
    height: CHART_HEIGHT,
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: BAR_GAP,
  },
  bar: {
    flex: 1,
    borderTopLeftRadius: BAR_RADIUS,
    borderTopRightRadius: BAR_RADIUS,
  },
  barCurrent: { backgroundColor: colors.primary },
  barPast: { backgroundColor: colors.chartBarPast },
  stub: {
    flex: 1,
    height: STUB_HEIGHT,
    borderRadius: STUB_HEIGHT / 2,
    backgroundColor: colors.track,
  },
  axis: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 12,
  },
  axisLabel: {
    fontSize: typography.footnote,
    color: colors.textSecondary,
  },
});
