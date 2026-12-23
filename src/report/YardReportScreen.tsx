import type { ReactNode } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Button from '../components/Button';
import Card from '../components/Card';
import ErrorState from '../components/ErrorState';
import Eyebrow from '../components/Eyebrow';
import Pill from '../components/Pill';
import StatRow from '../components/StatRow';
import { useAsyncResource } from '../components/useAsyncResource';
import { lawnGrassClass } from '../growth/growth';
import { useGrassGrowth, type GrassGrowthWeather } from '../growth/useGrassGrowth';
import { mowRepository, propertyRepository } from '../mow/asyncStorageRepositories';
import { formatMowDay } from '../mow/format';
import { formatHoc } from '../mow/hoc';
import type { RootStackScreenProps } from '../mow/navigation';
import { readAskedYear, reminderService, writeAskedYear } from '../reminder';
import ProgressGate from '../stats/ProgressGate';
import WeekChart from '../stats/WeekChart';
import { colors, spacing, typography } from '../theme';
import { syncReport } from './syncReport';
import {
  clippingsLine,
  deriveYardReport,
  gapDays,
  gapSpan,
  learnPaceHint,
  mowsInMonth,
  paceText,
  reportGapLine,
  reportMonthOf,
  REPORT_MIN_MOWS,
  SCALP_TIP,
  THIRD_RULE_TIP,
  thirdRuleText,
  type YardReport,
} from './yardReport';

type Props = RootStackScreenProps<'YardReport'>;

/** The pushed header title: `November 2026`. */
export function yardReportTitle(now: number): string {
  const m = reportMonthOf(now);
  return `${m.label} ${m.year}`;
}

/**
 * Where the weather stands for the report: `none` without a classed grass
 * type (no request is sent; every weather line falls to its own hint).
 */
type ReportWeather = 'ready' | 'loading' | 'failed' | 'none';

function reportWeather(classed: boolean, weather: GrassGrowthWeather): ReportWeather {
  if (!classed) return 'none';
  if (weather.phase === 'ready') return 'ready';
  if (weather.phase === 'loading') return 'loading';
  // No coordinate behaves as a failed fetch with nothing cached.
  return 'failed';
}

/** A Pro line still waiting on the weather. */
function Pending() {
  return <Text style={[styles.line, styles.muted]}>--</Text>;
}

/**
 * The Monthly Yard Report (yard-report.md section 7): last month's mows in
 * five cards. Derived on the fly from the log and the grass growth weather;
 * nothing is stored.
 */
export default function YardReportScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const { status, data, reload } = useAsyncResource(() =>
    Promise.all([
      mowRepository.listMows(),
      propertyRepository.getOrCreateDefault(),
      reminderService.getPermission().catch((e: unknown) => {
        if (__DEV__) console.warn(`[report] permission read failed: ${String(e)}`);
        return 'denied' as const;
      }),
      readAskedYear(),
    ]),
  );
  const mows = data?.[0] ?? [];
  const zones = data?.[1].zones ?? [];
  const classed = lawnGrassClass(zones) !== null;
  const exists = mowsInMonth(mows, reportMonthOf(Date.now())).length >= REPORT_MIN_MOWS;
  const growth = useGrassGrowth(data !== null && classed && exists, zones, mows, data, true);

  if (status === 'error') return <ErrorState onRetry={reload} />;
  if (data === null) return <View style={styles.container} />;
  const [, , permission, askedYear] = data;

  const weather = reportWeather(classed, growth.weather);
  const report: YardReport | null = deriveYardReport({
    sessions: mows,
    zones,
    days: growth.weather.phase === 'ready' ? growth.weather.cache.days : [],
    now: Date.now(),
  });
  if (report === null) {
    return (
      <View style={[styles.container, styles.content]}>
        <Text style={styles.line}>No report for last month.</Text>
      </View>
    );
  }

  const thisYear = new Date(Date.now()).getFullYear();
  const offerAsk = permission === 'undetermined' && askedYear !== thisYear;
  const ask = async () => {
    try {
      const answer = await reminderService.requestPermission();
      if (answer !== 'undetermined') await writeAskedYear(new Date(Date.now()).getFullYear());
      await syncReport(reminderService, mows, Date.now());
    } catch (e) {
      if (__DEV__) console.warn(`[report] ask failed: ${String(e)}`);
      Alert.alert('Could not turn on the report', 'Try again in a moment.');
    }
    reload();
  };
  const openLawn = () => navigation.navigate('Tabs', { screen: 'Lawn' });

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={[styles.content, { paddingBottom: spacing.xxl + insets.bottom }]}
      testID="yard-report"
    >
      <MowsCard report={report} weather={weather} onRetry={growth.retry} onOpenLawn={openLawn} />
      <GapCard report={report} weather={weather} />
      <ClippingsCard report={report} weather={weather} />
      <HocCard report={report} />
      <WeeksCard report={report} />
      {offerAsk && (
        <View style={styles.ask}>
          <Button
            label="Get next month's report on the 1st"
            variant="text"
            fullWidth
            onPress={() => void ask()}
          />
        </View>
      )}
    </ScrollView>
  );
}

function MowsCard({
  report,
  weather,
  onRetry,
  onOpenLawn,
}: {
  report: YardReport;
  weather: ReportWeather;
  onRetry: () => void;
  onOpenLawn: () => void;
}) {
  const pace = report.pace;
  let paceLine: ReactNode = null;
  if (pace.kind === 'noGrassType') {
    paceLine = (
      <Pressable onPress={onOpenLawn} accessibilityRole="link" hitSlop={8} style={styles.gapTop}>
        <Text style={[styles.lineMedium, styles.primary]}>{paceText(pace)}</Text>
      </Pressable>
    );
  } else if (weather === 'loading') {
    paceLine = (
      <View style={styles.gapTop}>
        <Pending />
      </View>
    );
  } else if (weather === 'failed') {
    paceLine = (
      <View style={[styles.gapTop, styles.retryRow]}>
        <Text style={styles.line}>Could not load the weather.</Text>
        <Pressable onPress={onRetry} accessibilityRole="button" hitSlop={8}>
          <Text style={[styles.lineMedium, styles.primary]}>Try again</Text>
        </Pressable>
      </View>
    );
  } else if (pace.kind === 'learning') {
    paceLine = (
      <View style={styles.gapTop}>
        <ProgressGate
          done={pace.done}
          total={3}
          label={`${pace.done} of 3`}
          hint={learnPaceHint(pace.left)}
        />
      </View>
    );
  } else if (pace.kind !== 'none') {
    paceLine = (
      <Text
        style={[
          styles.lineMedium,
          styles.gapTop,
          pace.kind === 'onPace' ? styles.primary : styles.ink,
        ]}
        testID="report-pace"
      >
        {paceText(pace)}
      </Text>
    );
  }
  return (
    <Card>
      <Eyebrow>MOWS</Eyebrow>
      <View style={styles.heroRow}>
        <Text style={styles.hero}>{report.mowCount}</Text>
        <Text style={styles.heroUnit}>mows</Text>
      </View>
      <Text style={[styles.lineInk, styles.gapSm]}>{reportGapLine(report)}</Text>
      {paceLine}
    </Card>
  );
}

function GapCard({ report, weather }: { report: YardReport; weather: ReportWeather }) {
  const gap = report.longestGap;
  const rule = weather === 'ready' ? thirdRuleText(gap) : null;
  return (
    <Card>
      <Eyebrow>LONGEST GAP</Eyebrow>
      <View style={styles.statRow}>
        <Text style={styles.stat}>{gapDays(gap)}</Text>
        <Text style={styles.line}>{gapSpan(gap)}</Text>
      </View>
      {weather === 'loading' && report.pace.kind !== 'noGrassType' && (
        <View style={styles.gapSm}>
          <Pending />
        </View>
      )}
      {rule !== null && (
        <>
          <Text
            style={[gap.overThird ? styles.lineInk : styles.line, styles.gapSm]}
            testID="report-third"
          >
            {rule}
          </Text>
          {gap.overThird && <Text style={[styles.tip, styles.gapSm]}>{THIRD_RULE_TIP}</Text>}
        </>
      )}
    </Card>
  );
}

function ClippingsCard({ report, weather }: { report: YardReport; weather: ReportWeather }) {
  const c = report.clippings;
  let body: ReactNode;
  if (c.kind === 'noGrassType')
    body = <Text style={styles.line}>Set a grass type to see this</Text>;
  else if (weather === 'failed') body = <Text style={styles.line}>Needs the weather.</Text>;
  else if (weather === 'loading') body = <Pending />;
  else if (c.kind === 'learning') body = <Text style={styles.line}>{learnPaceHint(c.left)}</Text>;
  else if (c.kind === 'gated') {
    body = (
      <>
        <Text style={styles.line}>Record bags after 2 short and 2 long gaps to compare</Text>
        <Text style={[styles.tip, styles.muted, styles.gapXs]}>
          {`${c.short} short, ${c.long} long so far`}
        </Text>
      </>
    );
  } else {
    body = (
      <>
        <StatRow
          cells={[
            { value: c.short.toFixed(1), label: 'bags after short gaps' },
            { value: c.long.toFixed(1), label: 'bags after long gaps' },
          ]}
        />
        <Text style={[styles.lineInk, styles.gapTop]}>{clippingsLine(c)}</Text>
      </>
    );
  }
  return (
    <Card>
      <Eyebrow>CLIPPINGS</Eyebrow>
      <View style={styles.gapTop}>{body}</View>
    </Card>
  );
}

function HocCard({ report }: { report: YardReport }) {
  const h = report.hoc;
  let body: ReactNode;
  if (h.kind === 'gated') {
    body = (
      <Text style={[styles.line, styles.gapTop]}>Set a height of cut on 2 mows to track drops</Text>
    );
  } else if (h.kind === 'steady') {
    body = (
      <>
        <Text style={[styles.stat, styles.gapTop]}>{`Steady at ${formatHoc(h.hocInches)}`}</Text>
        <Text style={[styles.line, styles.gapSm]}>No height drops this month.</Text>
      </>
    );
  } else {
    body = (
      <>
        <View style={styles.statRow}>
          <Text style={styles.stat}>{`${formatHoc(h.from)} to ${formatHoc(h.to)}`}</Text>
          <Text style={styles.line}>{formatMowDay(h.at)}</Text>
        </View>
        {h.scalp ? (
          <>
            <Pill label="Scalping risk" style={styles.gapSm} />
            <Text style={[styles.lineInk, styles.gapSm]}>{SCALP_TIP}</Text>
          </>
        ) : (
          <Text style={[styles.line, styles.gapSm]}>A gradual drop.</Text>
        )}
      </>
    );
  }
  return (
    <Card>
      <Eyebrow>HEIGHT OF CUT</Eyebrow>
      {body}
    </Card>
  );
}

function WeeksCard({ report }: { report: YardReport }) {
  return (
    <Card>
      <Eyebrow>LAST 8 WEEKS</Eyebrow>
      <View style={styles.gapTop}>
        <WeekChart weeks={report.weeks} endLabel={formatMowDay(report.month.end)} />
      </View>
      <View style={styles.gapLg}>
        <StatRow
          cells={[
            { value: report.seasonMows, label: 'mows this season' },
            {
              value: report.seasonHours.toFixed(1),
              label: 'hours this season',
            },
          ]}
        />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, gap: spacing.lg },
  heroRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: spacing.xs + 2,
    marginTop: spacing.sm,
  },
  hero: {
    fontSize: typography.heroValue,
    fontWeight: '700',
    color: colors.ink,
    fontVariant: ['tabular-nums'],
  },
  // 17 per the spec; no typography token has this job and the spec adds none.
  heroUnit: { fontSize: 17, color: colors.textSecondary },
  statRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    flexWrap: 'wrap',
    columnGap: spacing.sm,
    marginTop: spacing.md,
  },
  stat: {
    fontSize: typography.statValue,
    fontWeight: '600',
    color: colors.ink,
    fontVariant: ['tabular-nums'],
  },
  line: {
    fontSize: typography.bodySmall,
    lineHeight: 21,
    color: colors.textSecondary,
  },
  lineInk: {
    fontSize: typography.bodySmall,
    lineHeight: 21,
    color: colors.ink,
  },
  lineMedium: {
    fontSize: typography.bodySmall,
    lineHeight: 21,
    fontWeight: '500',
  },
  tip: {
    fontSize: typography.caption,
    lineHeight: 18,
    color: colors.textSecondary,
  },
  primary: { color: colors.primary },
  ink: { color: colors.ink },
  muted: { color: colors.textMuted },
  retryRow: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.sm },
  gapXs: { marginTop: spacing.xs },
  gapSm: { marginTop: spacing.sm },
  gapTop: { marginTop: spacing.md },
  gapLg: { marginTop: spacing.lg },
  ask: { marginTop: spacing.sm },
});
