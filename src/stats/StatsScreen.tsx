import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Button from '../components/Button';
import Card, { CARD_PADDING } from '../components/Card';
import ErrorState from '../components/ErrorState';
import Eyebrow from '../components/Eyebrow';
import StatRow, { type StatCell } from '../components/StatRow';
import { useAsyncResource } from '../components/useAsyncResource';
import { equipmentTypeLabel } from '../equipment/catalog';
import { coveredAreaSqFt, totalAreaSqFt } from '../lawn/zones';
import { mowRepository, propertyRepository } from '../mow/asyncStorageRepositories';
import { formatCompact, formatThousands } from '../mow/format';
import { formatHoc } from '../mow/hoc';
import type { RootStackScreenProps } from '../mow/navigation';
import ListRow from '../components/ListRow';
import { deriveYardReport, reportHeadline } from '../report/yardReport';
import ShareCardModal from '../share/ShareCardModal';
import { buildSeasonRecapModel } from '../share/seasonRecapModel';
import type { ShareCardModel } from '../share/shareCardModel';
import { colors, spacing, typography } from '../theme';
import {
  deriveStats,
  MIN_MOWS_FOR_AVERAGES,
  MIN_MOWS_FOR_AVG_HOC,
  MIN_MOWS_FOR_MOST_USED_TOOL,
} from './deriveStats';
import ProgressGate from './ProgressGate';
import { deriveSeasonRecap, recapSummary } from './seasonRecap';
import WeekChart from './WeekChart';
import { formatWeekMinutes, weeklyMinutes } from './weeklyChart';

type Props = RootStackScreenProps<'Statistics'>;

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

/** A 1 px rule between two rows inside a card. */
function Rule() {
  return <View style={styles.rule} />;
}

/**
 * Statistics (pushed from Profile): the last 12 weeks as a chart under the
 * streak, then lifetime totals, habits, and the lawn area. Every number comes
 * from deriveStats and weeklyMinutes; a stat that needs more data shows its
 * gate and what unlocks it, never a null.
 */
export default function StatsScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const [shareModel, setShareModel] = useState<ShareCardModel | null>(null);
  const { status, data, reload } = useAsyncResource(() =>
    Promise.all([mowRepository.listMows(), propertyRepository.getOrCreateDefault()]).then(
      ([mows, prop]) => {
        const now = Date.now();
        return {
          property: prop,
          // The lawn area (once drawn) unlocks the area-based stats; until then it's
          // 0 and those stats stay gated behind "Draw your lawn". Total lawn area =
          // sum of zone areas; 0 (no zones) reads as "no polygon" inside deriveStats.
          // Each mow contributes the area IT covered (per its zone selection),
          // resolved here so partial mows don't skew efficiency.
          stats: deriveStats(
            mows.map((m) => ({ ...m, coveredAreaSqFt: coveredAreaSqFt(m.zoneIds, prop.zones) })),
            { areaSqFt: totalAreaSqFt(prop.zones), now },
          ),
          weeks: weeklyMinutes(mows, now),
          // Offered Dec 1 to the end of Feb, when the season has a mow (D-103).
          recap: deriveSeasonRecap(mows, prop.zones, now),
          // Last month's Yard Report, all month (D-120). The row needs no weather.
          report: deriveYardReport({ sessions: mows, zones: prop.zones, days: [], now }),
        };
      },
    ),
  );

  // A rejected read surfaces the error state instead of hanging on blank.
  if (status === 'error') return <ErrorState onRetry={reload} />;
  // First read in flight: render nothing rather than a flash of empty stats.
  if (data === null) return <View style={styles.container} />;
  const { stats, property, weeks, recap, report } = data;

  const totalArea = totalAreaSqFt(property.zones);
  const thisWeek = weeks[weeks.length - 1];

  const lifetime: StatCell[] = [
    { value: stats.lifetimeMows, label: plural(stats.lifetimeMows, 'mow', 'mows') },
    { value: stats.lifetimeHours.toFixed(1), label: 'hours' },
  ];
  // Area stats need a traced lawn. Pace also needs time mowed, so its cell is
  // left out on its own until there is some.
  const areaLocked = stats.lifetimeAreaSqFt === null;
  const area: StatCell[] = [];
  if (stats.lifetimeAreaSqFt !== null) {
    area.push({ value: formatCompact(stats.lifetimeAreaSqFt), label: 'sq ft mowed' });
  }
  if (stats.sqFtPerMinute !== null) {
    area.push({ value: formatThousands(stats.sqFtPerMinute), label: 'sq ft/min' });
  }

  const averagesLocked = stats.avgDaysBetweenMows === null || stats.avgMowsPerWeek30d === null;
  const remainingForAverages = Math.max(0, MIN_MOWS_FOR_AVERAGES - stats.lifetimeMows);
  // The first gate promises only what the third mow delivers (the existing
  // hint copy). Average HOC and most-used tool each keep their own gate: enough mows is
  // not enough if too few of them recorded a height of cut or a tool.
  const tagged: StatCell[] = [];
  if (stats.averageHocInches !== null) {
    tagged.push({ value: formatHoc(stats.averageHocInches), label: 'average HOC' });
  }
  if (stats.mostUsedTool !== null) {
    tagged.push({
      value: equipmentTypeLabel(stats.mostUsedTool.type),
      label: `most used - ${stats.mostUsedTool.count} ${plural(
        stats.mostUsedTool.count,
        'mow',
        'mows',
      )}`,
    });
  }

  return (
    <>
      <ScrollView
        style={styles.container}
        contentContainerStyle={[styles.content, { paddingBottom: spacing.xxl + insets.bottom }]}
      >
        {report !== null && (
          <Card style={styles.rowCard}>
            <ListRow
              title={`${report.month.label} report`}
              subtitle={reportHeadline(report)}
              onPress={() => navigation.navigate('YardReport')}
            />
          </Card>
        )}

        {recap !== null && (
          <Card>
            <Eyebrow>{`${recap.year} SEASON`}</Eyebrow>
            <Text style={styles.seasonLine}>{recapSummary(recap)}</Text>
            <View style={styles.seasonAction}>
              <Button
                label="Share your season"
                variant="primary"
                fullWidth
                onPress={() => setShareModel(buildSeasonRecapModel(recap, property.zones))}
              />
            </View>
          </Card>
        )}

        <Card style={styles.card}>
          <Eyebrow>LAST 12 WEEKS</Eyebrow>
          <View style={styles.chartHead}>
            <View style={styles.chartHeadMain}>
              <Text style={styles.headline} numberOfLines={1} adjustsFontSizeToFit>
                {`${stats.currentStreakWeeks} week streak`}
              </Text>
              {/* With no sessions the sub line is omitted, never `Longest 0 weeks`. */}
              {stats.longestStreakWeeks > 0 && (
                <Text style={styles.sub}>
                  {`Longest ${stats.longestStreakWeeks} ${plural(
                    stats.longestStreakWeeks,
                    'week',
                    'weeks',
                  )}`}
                </Text>
              )}
            </View>
            <View style={styles.chartHeadSide}>
              <Text style={styles.weekValue}>{formatWeekMinutes(thisWeek.minutes)}</Text>
              <Text style={styles.sub}>this week</Text>
            </View>
          </View>
          <WeekChart weeks={weeks} />
        </Card>

        <Card style={styles.card}>
          <Eyebrow>LIFETIME</Eyebrow>
          <StatRow cells={lifetime} />
          {areaLocked ? (
            <>
              <Rule />
              <Text style={styles.hint}>Draw your lawn to unlock area and efficiency.</Text>
              <Button
                label="Draw your lawn"
                variant="secondary"
                fullWidth
                onPress={() =>
                  navigation.navigate('LawnDraw', { propertyId: property.id, mode: 'create' })
                }
              />
            </>
          ) : (
            area.length > 0 && (
              <>
                <Rule />
                <StatRow cells={area} />
              </>
            )
          )}
        </Card>

        <Card style={styles.card}>
          <Eyebrow>HABITS</Eyebrow>
          {averagesLocked ? (
            <ProgressGate
              done={stats.lifetimeMows}
              total={MIN_MOWS_FOR_AVERAGES}
              label={`${Math.min(stats.lifetimeMows, MIN_MOWS_FOR_AVERAGES)} of ${MIN_MOWS_FOR_AVERAGES} mows`}
              hint={`Log ${remainingForAverages} more ${plural(
                remainingForAverages,
                'mow',
                'mows',
              )} to unlock averages.`}
            />
          ) : (
            <>
              <StatRow
                cells={[
                  {
                    value: (stats.avgDaysBetweenMows as number).toFixed(1),
                    label: 'days between mows',
                  },
                  {
                    value: (stats.avgMowsPerWeek30d as number).toFixed(1),
                    label: 'mows / week (30d)',
                  },
                ]}
              />
              {tagged.length > 0 && (
                <>
                  <Rule />
                  <StatRow cells={tagged} />
                </>
              )}
              {stats.averageHocInches === null && (
                <>
                  <Rule />
                  <ProgressGate
                    done={stats.mowsWithHoc}
                    total={MIN_MOWS_FOR_AVG_HOC}
                    label={`${Math.min(stats.mowsWithHoc, MIN_MOWS_FOR_AVG_HOC)} of ${MIN_MOWS_FOR_AVG_HOC} mows with a height of cut`}
                    hint={`Log ${MIN_MOWS_FOR_AVG_HOC} mows with a height of cut to unlock average HOC.`}
                  />
                </>
              )}
              {stats.mostUsedTool === null && (
                <>
                  <Rule />
                  <ProgressGate
                    done={stats.mowsWithTool}
                    total={MIN_MOWS_FOR_MOST_USED_TOOL}
                    label={`${Math.min(stats.mowsWithTool, MIN_MOWS_FOR_MOST_USED_TOOL)} of ${MIN_MOWS_FOR_MOST_USED_TOOL} mows with a tool`}
                    hint={`Log ${MIN_MOWS_FOR_MOST_USED_TOOL} mows with a tool to unlock your most-used tool.`}
                  />
                </>
              )}
            </>
          )}
        </Card>

        {totalArea > 0 && (
          <Card style={styles.lawnRow}>
            <View style={styles.lawnText}>
              <Eyebrow>LAWN AREA</Eyebrow>
              <Text style={styles.lawnValue}>{`${formatThousands(totalArea)} sq ft`}</Text>
            </View>
            <Pressable
              // A lawn has multiple zones; edit them on the Lawn tab. This screen
              // is pushed on the root stack, so pop back to the EXISTING Tabs
              // route (navigate would push a second one on top).
              onPress={() => navigation.popTo('Tabs', { screen: 'Lawn' })}
              accessibilityRole="button"
              hitSlop={12}
              style={({ pressed }) => pressed && styles.pressed}
            >
              <Text style={styles.lawnLink}>Manage zones</Text>
            </Pressable>
          </Card>
        )}
      </ScrollView>
      {shareModel && <ShareCardModal model={shareModel} onClose={() => setShareModel(null)} />}
    </>
  );
}

const styles = StyleSheet.create({
  rowCard: { paddingVertical: spacing.xs, paddingHorizontal: CARD_PADDING },
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    padding: spacing.lg,
    gap: spacing.lg,
  },
  card: { gap: spacing.lg },
  seasonLine: {
    marginTop: spacing.xs,
    fontSize: typography.statValue,
    fontWeight: '600',
    color: colors.ink,
  },
  seasonAction: { marginTop: spacing.lg },
  rule: {
    height: 1,
    backgroundColor: colors.hairlineOnSurface,
  },
  chartHead: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  chartHeadMain: { flex: 1, gap: 2 },
  chartHeadSide: { alignItems: 'flex-end', gap: 2 },
  headline: {
    fontSize: typography.chartHeadline,
    fontWeight: '700',
    color: colors.ink,
    fontVariant: ['tabular-nums'],
  },
  weekValue: {
    fontSize: typography.chartSideValue,
    fontWeight: '600',
    color: colors.ink,
    fontVariant: ['tabular-nums'],
  },
  sub: {
    fontSize: typography.caption,
    color: colors.textSecondary,
  },
  hint: {
    fontSize: typography.bodySmall,
    lineHeight: 20,
    color: colors.textSecondary,
  },
  lawnRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  lawnText: { flex: 1, gap: 2 },
  lawnValue: {
    fontSize: typography.titleLarge,
    fontWeight: '600',
    color: colors.ink,
    fontVariant: ['tabular-nums'],
  },
  lawnLink: {
    fontSize: typography.bodySmall,
    fontWeight: '600',
    color: colors.primary,
  },
  pressed: { opacity: 0.7 },
});
