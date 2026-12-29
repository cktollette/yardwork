import { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Button from '../components/Button';
import { useIsFocused } from '@react-navigation/native';
import { StatusBar } from 'expo-status-bar';
import Card, { CARD_PADDING } from '../components/Card';
import ErrorState from '../components/ErrorState';
import ListRow from '../components/ListRow';
import { useAsyncResource } from '../components/useAsyncResource';
import GrassGrowthCard from '../growth/GrassGrowthCard';
import { lawnGrassClass } from '../growth/growth';
import { growthCardModel } from '../growth/growthCardModel';
import { useGrassGrowth } from '../growth/useGrassGrowth';
import { coveredAreaSqFt, totalAreaSqFt } from '../lawn/zones';
import { mowRepository, propertyRepository } from '../mow/asyncStorageRepositories';
import { formatDuration } from '../mow/format';
import { isIdle } from '../mow/mowSegments';
import { isMowJob, jobNoun, sessionJob } from '../mow/job';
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
import LawnHero from './LawnHero';
import LastSessionCard from './LastSessionCard';
import SeasonHero from './SeasonHero';
import SessionHero from './SessionHero';
import {
  heroStatusLine,
  lastSessionLines,
  seasonHeroStats,
  sessionHeroLabel,
  sessionHeroStats,
  type HeroStatus,
} from './heroModel';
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
import { deriveSeasonRecap } from '../stats/seasonRecap';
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

/** The four hero states of a Home that has at least one mow. */
type HomeStatus = 'inProgress' | 'mowedThisWeek' | 'streakAtRisk' | 'streakLapsed';

/**
 * The Home tab (bold-home.md, D-131): a hero edge to edge under the status bar
 * (the Lawn hero before any session, else the Session hero), then quiet cards. All data comes through the repository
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
  // Light status bar text over the hero; dark once the hero has scrolled past it.
  const insets = useSafeAreaInsets();
  const focused = useIsFocused();
  const [pastHero, setPastHero] = useState(false);
  // The dark band's drawn height (picture, and the Lawn hero's link row).
  const [heroHeight, setHeroHeight] = useState(0);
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
  const statusBar = focused ? <StatusBar style={pastHero ? 'dark' : 'light'} /> : null;
  // The status bar turns dark once the dark band has scrolled past it.
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const past = heroHeight > 0 && e.nativeEvent.contentOffset.y > heroHeight - insets.top;
    if (past !== pastHero) setPastHero(past);
  };
  // Pulling down past the top shows more dark ground, not the light one.
  const overscroll = <View style={styles.overscroll} />;
  const startMow = () => navigation.navigate('Mow');
  // A session mowed without the timer: Save mow with the date, start time, and
  // duration editable. Hidden while a mow is running (that one is finished,
  // not logged).
  const logPastMow = () =>
    navigation.navigate('SaveMow', { draft: newPastMowDraft(Date.now()), manual: true });
  const pastMowButton = mowInProgress ? null : (
    <Button label="Log a past mow" variant="text" fullWidth onPress={logPastMow} />
  );

  // Empty: no session ever logged. The Lawn hero, then Start mow and Log a past mow.
  if (mows.length === 0) {
    const area = totalAreaSqFt(property.zones);
    return (
      <>
        {statusBar}
        <ScrollView
          style={styles.container}
          contentContainerStyle={{ paddingBottom: tabBarClearance }}
          onScroll={onScroll}
          scrollEventThrottle={64}
        >
          {overscroll}
          <LawnHero
            onHeight={setHeroHeight}
            zones={property.zones}
            areaText={area > 0 ? Math.round(area).toLocaleString('en-US') : null}
            onDrawLawn={() =>
              navigation.navigate('LawnDraw', { propertyId: property.id, mode: 'create' })
            }
          />
          {/* While the first mow is running the banner carries Finish instead. */}
          {!mowInProgress && (
            <View style={[styles.content, styles.actions]}>
              <Button label="Start mow" variant="primary" fullWidth onPress={startMow} />
              {pastMowButton}
            </View>
          )}
        </ScrollView>
      </>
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
  // In the dormant season (D-110) an empty week cannot break the streak, so
  // the status line says the streak is on hold rather than nag. A week kept by
  // a leaf cleanup or a pre-emergent is the good state too: the label says what.
  const heroStatus: HeroStatus =
    homeStatus === 'streakAtRisk' && isDormantNow(now) ? 'onHold' : homeStatus;
  const lastJob = sessionJob(lastMow);
  const lastNoun = jobNoun(lastJob);
  // The area THAT session covered; dropped with no lawn drawn.
  const lastMowArea = areaSqFt !== null ? coveredAreaSqFt(lastMow.zoneIds, property.zones) : 0;
  const lastAfter =
    typeof lastMow.afterPhotoUri === 'string' && lastMow.afterPhotoUri.length > 0
      ? lastMow.afterPhotoUri
      : null;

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
  // (D-131); the no-zone row stays a row; the Season hero, when on offer, sits above it.
  const preEmergent = mowInProgress
    ? null
    : preEmergentCardModel({
        now,
        zone: property.hardinessZone,
        hasOpener: seasonOpener(mows, now) !== null,
        permission: reminder.permission,
        askedYear: reminder.askedYear,
      });
  // The Season hero (D-131): a recap on offer, no session this week, no mow
  // running (recap is null then). It replaces the old recap row.
  const seasonHero = recap !== null && !mowedThisWeek ? recap : null;
  const seasonPhoto =
    seasonHero === null
      ? null
      : (mows.find(
          (m) =>
            isMowJob(m) &&
            new Date(m.startedAt).getFullYear() === seasonHero.year &&
            typeof m.afterPhotoUri === 'string' &&
            m.afterPhotoUri.length > 0,
        )?.afterPhotoUri ?? null);
  const lastLines = lastSessionLines(lastJob, lastMow.startedAt, lastMowArea);
  // The zones the last session covered: the Session hero's map, the Last session card's art.
  const lastZones =
    lastMow.zoneIds == null
      ? property.zones
      : property.zones.filter((z) => lastMow.zoneIds!.includes(z.id));

  return (
    <>
      {statusBar}
      <ScrollView
        style={styles.container}
        contentContainerStyle={contentStyle}
        onScroll={onScroll}
        scrollEventThrottle={64}
      >
        {overscroll}
        {seasonHero !== null ? (
          <>
            <View style={styles.hero}>
              <SeasonHero
                photoUri={seasonPhoto}
                zones={property.zones}
                year={seasonHero.year}
                mows={seasonHero.mows}
                stats={seasonHeroStats(seasonHero)}
                onSeeSeason={() =>
                  setShareModel(buildSeasonRecapModel(seasonHero, property.zones))
                }
                onHeight={setHeroHeight}
              />
            </View>
            {/* Under a Season hero: Start mow, then the hand entry. */}
            <View style={styles.actions}>
              <Button label="Start mow" variant="primary" fullWidth onPress={startMow} />
              {pastMowButton}
            </View>
          </>
        ) : (
          <>
            <View style={styles.hero}>
              <SessionHero
                photoUri={lastAfter}
                label={sessionHeroLabel(lastJob, lastMow.startedAt, now)}
                duration={formatDuration(lastMow.durationSeconds)}
                streak={streak}
                // Binary ring: full only when this week has a session. A mow in
                // progress is not logged yet, so its ring stays empty.
                ringFull={homeStatus === 'mowedThisWeek'}
                status={heroStatusLine(heroStatus)}
                stats={sessionHeroStats({
                  coveredSqFt: lastMowArea,
                  hocInches: lastMow.hocInches,
                  clippingBags: lastMow.clippingBags,
                  activity: lastMow.activity,
                })}
                action={
                  homeStatus === 'inProgress'
                    ? null
                    : homeStatus === 'mowedThisWeek'
                      ? {
                          label: lastJob === 'mow' ? 'Share last mow' : `Share ${lastNoun}`,
                          onPress: () =>
                            setShareModel(
                              buildShareCardModel(lastMow, property.zones, {
                                seasonOpener: isSeasonOpener(lastMow, mows, Date.now()),
                              }),
                            ),
                        }
                      : { label: 'Start mow', onPress: startMow }
                }
                onOpen={() => navigation.navigate('MowDetail', { mowId: lastMow.id })}
                mapZones={lastZones}
                onPictureHeight={setHeroHeight}
              />
            </View>

            {/* Under a Session hero only the hand entry shows, as a text button. */}
            {pastMowButton}
          </>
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

        {seasonHero !== null && (
          <LastSessionCard
            label={lastLines.label}
            duration={formatDuration(lastMow.durationSeconds)}
            meta={lastLines.meta}
            zones={lastZones}
            onOpen={() => navigation.navigate('MowDetail', { mowId: lastMow.id })}
          />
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
  // The hero runs edge to edge: it takes back the content padding.
  hero: { marginTop: -spacing.lg, marginHorizontal: -spacing.lg },
  overscroll: {
    position: 'absolute',
    top: -1000,
    height: 1000,
    left: 0,
    right: 0,
    backgroundColor: colors.deepGreen,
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
