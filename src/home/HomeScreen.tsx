import { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Button from '../components/Button';
import Card, { CARD_PADDING } from '../components/Card';
import ErrorState from '../components/ErrorState';
import Eyebrow from '../components/Eyebrow';
import ListRow from '../components/ListRow';
import Pill, { type PillTone } from '../components/Pill';
import StreakRing from '../components/StreakRing';
import { useAsyncResource } from '../components/useAsyncResource';
import GrassGrowthCard from '../growth/GrassGrowthCard';
import { lawnGrassClass } from '../growth/growth';
import { growthCardModel } from '../growth/growthCardModel';
import { useGrassGrowth } from '../growth/useGrassGrowth';
import { coveredAreaSqFt, totalAreaSqFt } from '../lawn/zones';
import { mowRepository, propertyRepository } from '../mow/asyncStorageRepositories';
import { formatDuration, formatMowDay } from '../mow/format';
import { isIdle } from '../mow/mowSegments';
import { isLeafCleanup, isMowJob, jobNoun, sessionJob } from '../mow/job';
import { newPastMowDraft } from '../mow/pastMow';
import { isSeasonOpener, seasonOpener } from '../mow/seasonOpener';
import type { RootTabScreenProps } from '../mow/navigation';
import { useUnfinishedMowRecovery } from '../mow/unfinishedMowRecovery';
import { useInProgressTimer } from '../mow/useInProgressTimer';
import { useTabBarClearance } from '../navigation/tabBarMetrics';
import {
  chooseSeasonRow,
  readAskedYear,
  reminderService,
  syncReminder,
  writeAskedYear,
  type NotificationPermission,
} from '../reminder';
import { readDismissedMonth, writeDismissedMonth } from '../report/dismissedStore';
import { syncReport } from '../report/syncReport';
import YardReportCard from '../report/YardReportCard';
import SeasonCard from './SeasonCard';
import PreEmergentCard from './PreEmergentCard';
import { preEmergentCardModel } from './preEmergentCard';
import { seasonCardModel } from './seasonCard';
import {
  cardLine,
  deriveYardReport,
  inHomeCardDays,
  mowsInMonth,
  reportHeadline,
  reportMonthOf,
  REPORT_MIN_MOWS,
} from '../report/yardReport';
import ShareCardModal from '../share/ShareCardModal';
import { buildSeasonRecapModel } from '../share/seasonRecapModel';
import { buildShareCardModel, type ShareCardModel } from '../share/shareCardModel';
import {
  deriveStats,
  hasMowInCurrentWeek,
  isDormantNow,
} from '../stats/deriveStats';
import { deriveSeasonRecap, recapSummary } from '../stats/seasonRecap';
import { colors, spacing, typography } from '../theme';

type Props = RootTabScreenProps<'Home'>;

/** Permission and the last ask, read with the log. A failed read asks nothing. */
async function readReminderState(): Promise<{
  permission: NotificationPermission;
  askedYear: number | null;
}> {
  const [permission, askedYear] = await Promise.all([
    // A failed read hides the ask (no prompt from a state we cannot see).
    reminderService.getPermission().catch((e: unknown) => {
      if (__DEV__) console.warn(`[reminder] permission read failed: ${String(e)}`);
      return 'denied' as const;
    }),
    readAskedYear(),
  ]);
  return { permission, askedYear };
}

const RING_SIZE = 68;
const RING_BAND = 6;

/** The four hero states of a Home that has at least one mow. */
type HomeStatus = 'inProgress' | 'mowedThisWeek' | 'streakAtRisk' | 'streakLapsed';

const STATUS_PILL: Record<HomeStatus, { label: string; tone: PillTone }> = {
  inProgress: { label: 'Mowing now', tone: 'positive' },
  mowedThisWeek: { label: 'Mowed this week', tone: 'positive' },
  streakAtRisk: { label: 'Mow to keep your streak', tone: 'neutral' },
  streakLapsed: { label: 'Start a new streak', tone: 'neutral' },
};

/** The streak ring with its label, pinned to the right of the hero card. */
function HeroRing({ value, full }: { value: number; full: boolean }) {
  return (
    <View style={styles.ringColumn}>
      <StreakRing value={value} size={RING_SIZE} band={RING_BAND} full={full} />
      <Text style={styles.ringLabel}>wk streak</Text>
    </View>
  );
}

/**
 * The Home tab: one hero (the last mow and the streak), one action, and the
 * all-time totals on the ground. All data comes through the repository
 * interfaces; the derived numbers come from the shared deriveStats module.
 * Refreshes on focus so a just-saved mow shows up on return.
 */
export default function HomeScreen({ navigation }: Props) {
  // On launch, offer to manually log an in-progress mow that survived a kill but
  // could not be restored (quarantined by timerStorage). The hook shows at most
  // once. "Yes" routes the salvaged draft into the normal SaveMow flow; no
  // record is written unless the user taps Save there.
  useUnfinishedMowRecovery(
    useCallback((draft) => navigation.navigate('SaveMow', { draft, manual: true }), [navigation]),
  );

  // Refreshes on focus so a just-saved mow shows up on return. The reminder
  // state rides the same read so the season row never flashes.
  const { status, data, reload } = useAsyncResource(() =>
    Promise.all([
      mowRepository.listMows(),
      propertyRepository.getOrCreateDefault(),
      readReminderState(),
      readDismissedMonth(),
    ]),
  );
  // Keep the one scheduled reminder in line with the zone and the log on every
  // load: a new zone or a new season opener reschedules it. Never prompts.
  useEffect(() => {
    if (data === null) return;
    void syncReminder(reminderService, data[1].hardinessZone, data[0], Date.now());
    // The Monthly Yard Report's one notification follows this month's log (D-120).
    void syncReport(reminderService, data[0], Date.now());
  }, [data]);
  // The same shared store the in-progress banner reads.
  const timer = useInProgressTimer();
  const tabBarClearance = useTabBarClearance();
  const [shareModel, setShareModel] = useState<ShareCardModel | null>(null);
  // Grass growth (D-115): only when the card can show growth (a mow logged, a
  // classed grass type, no mow running), so no weather request is sent for a
  // card that cannot use it.
  const growthShown =
    data !== null && data[0].some((m) => isMowJob(m)) && lawnGrassClass(data[1].zones) !== null;
  const growthActive = growthShown && !(timer.loaded && !isIdle(timer.state));
  // While last month has a Yard Report, the fetch asks for the full 92 days so
  // the report month is covered (yard-report.md section 2).
  const reportLive =
    data !== null && mowsInMonth(data[0], reportMonthOf(Date.now())).length >= REPORT_MIN_MOWS;
  const growth = useGrassGrowth(
    growthActive,
    data?.[1].zones ?? [],
    data?.[0] ?? [],
    data,
    reportLive,
  );

  // A rejected read surfaces the error state instead of hanging on blank.
  if (status === 'error') return <ErrorState onRetry={reload} />;
  // First read in flight: render nothing rather than a flash of the empty state.
  if (data === null) return <View style={styles.container} />;
  const [mows, property, reminder, dismissedMonth] = data;

  const mowInProgress = timer.loaded && !isIdle(timer.state);
  const contentStyle = [styles.content, { paddingBottom: tabBarClearance }];
  const startMow = () => navigation.navigate('Mow');
  // A session mowed without the timer: Save mow with the date, start time, and
  // duration editable. Hidden while a mow is running (that one is finished,
  // not logged).
  const logPastMow = () =>
    navigation.navigate('SaveMow', { draft: newPastMowDraft(Date.now()), manual: true });
  const pastMowButton = mowInProgress ? null : (
    <Button label="Log a past mow" variant="text" fullWidth onPress={logPastMow} />
  );

  // Empty: no mow ever logged.
  if (mows.length === 0) {
    return (
      <ScrollView style={styles.container} contentContainerStyle={contentStyle}>
        {/* One VoiceOver element that reads the card's content. */}
        <View
          accessible
          accessibilityLabel="No mows yet. Log your first mow. Start the timer when the mower starts. Your streak starts at one. 0 week streak"
        >
          <Card style={styles.hero}>
            <View style={styles.heroMain}>
              <Eyebrow>NO MOWS YET</Eyebrow>
              <Text style={styles.emptyTitle}>Log your first mow</Text>
              <Text style={styles.emptyBody}>
                Start the timer when the mower starts. Your streak starts at one.
              </Text>
            </View>
            <HeroRing value={0} full={false} />
          </Card>
        </View>
        {/* While the first mow is running the banner carries Finish instead. */}
        {!mowInProgress && (
          <View style={styles.actions}>
            <Button label="Start mow" variant="primary" fullWidth onPress={startMow} />
            {pastMowButton}
          </View>
        )}
      </ScrollView>
    );
  }

  const now = Date.now();
  // Total lawn area = sum of zone areas; null (no zones) keeps area stats gated.
  const totalArea = totalAreaSqFt(property.zones);
  const areaSqFt = totalArea > 0 ? totalArea : null;
  // Each mow contributes the area it covered (per its zone selection) so partial
  // mows don't skew the totals; absent zoneIds resolves to the whole lawn.
  const stats = deriveStats(
    mows.map((m) => ({ ...m, coveredAreaSqFt: coveredAreaSqFt(m.zoneIds, property.zones) })),
    { areaSqFt, now },
  );
  const lastMow = mows[0]; // listMows returns newest-first
  const streak = stats.currentStreakWeeks;
  // Same Monday-based local weeks the streak counts in (deriveStats).
  const mowedThisWeek = hasMowInCurrentWeek(mows, now);

  const homeStatus: HomeStatus = mowInProgress
    ? 'inProgress'
    : mowedThisWeek
      ? 'mowedThisWeek'
      : streak > 0
        ? 'streakAtRisk'
        : 'streakLapsed';
  // A week kept alive by a leaf cleanup or a pre-emergent alone has a full
  // ring but was not mowed: the pill says what was logged (leaves first).
  const notMowedThisWeek =
    homeStatus === 'mowedThisWeek' &&
    !hasMowInCurrentWeek(
      mows.filter((m) => isMowJob(m)),
      now,
    );
  // In the dormant season (D-110) an empty week cannot break the streak, so
  // the at-risk pill would nag about nothing: it says the streak is on hold.
  const onHold = homeStatus === 'streakAtRisk' && isDormantNow(now);
  const pill = onHold
    ? { label: 'Streak on hold for winter', tone: 'neutral' as const }
    : !notMowedThisWeek
      ? STATUS_PILL[homeStatus]
      : hasMowInCurrentWeek(
            mows.filter((m) => isLeafCleanup(m)),
            now,
          )
        ? { label: 'Leaves cleared this week', tone: 'positive' as const }
        : { label: 'Pre-emergent down this week', tone: 'positive' as const };

  // The area THAT mow covered; the segment is dropped with no lawn drawn (or
  // when every zone it covered has since been deleted).
  const lastMowArea = areaSqFt !== null ? coveredAreaSqFt(lastMow.zoneIds, property.zones) : 0;
  const meta =
    lastMowArea > 0
      ? `${formatMowDay(lastMow.startedAt)} - ${Math.round(lastMowArea).toLocaleString('en-US')} sq ft`
      : formatMowDay(lastMow.startedAt);

  const duration = formatDuration(lastMow.durationSeconds);
  // The card is one button, so its label must carry the content (a bare
  // "open" label would hide the numbers from VoiceOver); the action is the hint.
  // The hero shows the newest session, which may be a leaf cleanup or a
  // pre-emergent.
  const lastJob = sessionJob(lastMow);
  const lastNoun = jobNoun(lastJob);
  const heroLabel = `Last ${lastNoun} ${duration}, ${meta}. ${pill.label}. ${streak} week streak`;

  // The season row (spec pre-emergent.md section 3): the pre-emergent reminder
  // and window rows first, then the Season Recap (D-103, Dec 1 to the end of
  // Feb). Never while a mow is running (the banner owns the bottom then).
  const recap = mowInProgress ? null : deriveSeasonRecap(mows, property.zones, now);
  const seasonRow = chooseSeasonRow({
    now,
    zone: property.hardinessZone,
    hasOpener: seasonOpener(mows, now) !== null,
    permission: reminder.permission,
    askedYear: reminder.askedYear,
    hasRecap: recap !== null,
    mowInProgress,
  });
  // The reload re-reads the permission, and the load effect then schedules.
  const askForReminder = async () => {
    try {
      const answer = await reminderService.requestPermission();
      if (answer !== 'undetermined') await writeAskedYear(new Date(Date.now()).getFullYear());
    } catch (e) {
      if (__DEV__) console.warn(`[reminder] ask failed: ${String(e)}`);
      Alert.alert('Could not set the reminder', 'Try again in a moment.');
    }
    reload();
  };
  // Only the no-zone row is still a row; the card carries the other states.
  // chooseSeasonRow still builds ask/set/open: Home reads only noZone and recap.
  const onSeasonRow = () => navigation.navigate('Profile', { openLocation: true });

  // The Monthly Yard Report card: the 1st to the 10th, until dismissed, never
  // while a mow is running (D-120).
  const reportMonth = reportMonthOf(now);
  const report =
    reportLive && !mowInProgress && inHomeCardDays(now) && dismissedMonth !== reportMonth.key
      ? deriveYardReport({
          sessions: mows,
          zones: property.zones,
          days: growth.weather.phase === 'ready' ? growth.weather.cache.days : [],
          now,
        })
      : null;
  const dismissReport = async () => {
    try {
      await writeDismissedMonth(reportMonth.key);
    } catch {
      Alert.alert('Could not dismiss the report', 'Try again in a moment.');
    }
    reload();
  };

  const areaLocked = stats.lifetimeAreaSqFt === null;
  const season = seasonCardModel(mows, now);
  // The Pre-emergent card replaces the season row's set, ask and open states
  // (D-131); the no-zone row stays a row, and the recap row shows beside the card.
  const preEmergent = mowInProgress
    ? null
    : preEmergentCardModel({
        now,
        zone: property.hardinessZone,
        hasOpener: seasonOpener(mows, now) !== null,
        permission: reminder.permission,
        askedYear: reminder.askedYear,
      });
  const showRecapRow = recap !== null && seasonRow?.kind !== 'noZone';

  return (
    <>
      <ScrollView style={styles.container} contentContainerStyle={contentStyle}>
        <Pressable
          onPress={() => navigation.navigate('MowDetail', { mowId: lastMow.id })}
          accessibilityRole="button"
          accessibilityLabel={heroLabel}
          accessibilityHint="Opens mow detail"
          style={({ pressed }) => pressed && styles.pressed}
        >
          <Card style={styles.hero}>
            <View style={styles.heroMain}>
              <Eyebrow>{`LAST ${lastNoun.toUpperCase()}`}</Eyebrow>
              <Text style={styles.heroValue} numberOfLines={1} adjustsFontSizeToFit>
                {duration}
              </Text>
              <Text style={styles.heroMeta}>{meta}</Text>
              <Pill label={pill.label} tone={pill.tone} style={styles.heroPill} />
            </View>
            {/* Binary ring: full only when this week has a mow. A mow in
                progress is not logged yet, so its ring stays empty. */}
            <HeroRing value={streak} full={homeStatus === 'mowedThisWeek'} />
          </Card>
        </Pressable>

        {/* One filled action, with the hand entry under it as a text button. */}
        {homeStatus !== 'inProgress' && (
          <View style={styles.actions}>
            {homeStatus === 'mowedThisWeek' ? (
              <Button
                label={lastJob === 'mow' ? 'Share last mow' : `Share ${lastNoun}`}
                variant="primary"
                fullWidth
                onPress={() =>
                  setShareModel(
                    buildShareCardModel(lastMow, property.zones, {
                      seasonOpener: isSeasonOpener(lastMow, mows, Date.now()),
                    }),
                  )
                }
              />
            ) : (
              <Button label="Start mow" variant="primary" fullWidth onPress={startMow} />
            )}
            {pastMowButton}
          </View>
        )}

        {report !== null && (
          <YardReportCard
            label={`${report.month.label} report`}
            headline={reportHeadline(report)}
            line={cardLine(report, growth.weather.phase === 'ready')}
            onOpen={() => navigation.navigate('YardReport')}
            onDismiss={() => void dismissReport()}
          />
        )}

        {preEmergent !== null && (
          <PreEmergentCard
            model={preEmergent}
            onOpenMow={() => navigation.navigate('Mow')}
            onRemind={() => void askForReminder()}
          />
        )}

        {homeStatus !== 'inProgress' && mows.some((m) => isMowJob(m)) && (
          <GrassGrowthCard
            model={growthCardModel({
              weather: growth.weather,
              zones: property.zones,
              mows,
              now,
            })}
            onOpenLawn={() => navigation.navigate('Lawn')}
            onDrawLawn={() =>
              navigation.navigate('LawnDraw', { propertyId: property.id, mode: 'create' })
            }
            onRetry={growth.retry}
          />
        )}

        {season !== null && (
          <SeasonCard model={season} onOpen={() => navigation.navigate('Statistics')} />
        )}

        {/* ALL TIME left Home (D-131): Statistics shows the same under LIFETIME.
            With no lawn drawn, the slot keeps the way to unlock sq ft. */}
        {areaLocked && (
          <Pressable
            onPress={() =>
              navigation.navigate('LawnDraw', { propertyId: property.id, mode: 'create' })
            }
            accessibilityRole="link"
            hitSlop={8}
            style={({ pressed }) => [styles.unlock, pressed && styles.pressed]}
          >
            <Text style={styles.unlockText}>Draw your lawn to unlock sq ft</Text>
          </Pressable>
        )}

        {showRecapRow && recap !== null && (
          <Card style={styles.seasonCard}>
            <ListRow
              title={`Your ${recap.year} season`}
              subtitle={recapSummary(recap)}
              onPress={() => setShareModel(buildSeasonRecapModel(recap, property.zones))}
            />
          </Card>
        )}
        {seasonRow?.kind === 'noZone' && (
          <Card style={styles.seasonCard}>
            <ListRow title={seasonRow.title} subtitle={seasonRow.subtitle} onPress={onSeasonRow} />
          </Card>
        )}
      </ScrollView>
      {shareModel && <ShareCardModal model={shareModel} onClose={() => setShareModel(null)} />}
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    padding: spacing.lg,
    gap: spacing.md, // 12 between cards (bold-home.md)
  },
  // The text button's own padding is the gap to the filled one above it.
  actions: { gap: spacing.xs },
  seasonCard: { paddingVertical: spacing.xs, paddingHorizontal: CARD_PADDING },
  hero: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
  },
  heroMain: {
    flex: 1,
  },
  heroValue: {
    fontSize: typography.heroValue,
    fontWeight: '700',
    color: colors.ink,
    fontVariant: ['tabular-nums'],
    marginTop: spacing.xs,
  },
  heroMeta: {
    fontSize: typography.bodySmall,
    color: colors.textSecondary,
    marginTop: 2,
  },
  heroPill: {
    marginTop: spacing.md,
  },
  ringColumn: {
    alignItems: 'center',
    gap: spacing.xs + 2,
  },
  ringLabel: {
    fontSize: typography.footnote,
    color: colors.textSecondary,
  },
  emptyTitle: {
    fontSize: typography.heading,
    fontWeight: '700',
    color: colors.ink,
    marginTop: spacing.sm,
  },
  emptyBody: {
    fontSize: typography.bodySmall,
    lineHeight: 21,
    color: colors.textSecondary,
    marginTop: spacing.xs,
  },
  unlock: {
    alignSelf: 'center',
    marginTop: spacing.md,
  },
  unlockText: {
    fontSize: typography.bodySmall,
    fontWeight: '600',
    color: colors.primary,
  },
  pressed: {
    opacity: 0.7,
  },
});
