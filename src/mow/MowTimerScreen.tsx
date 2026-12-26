import { useIsFocused } from '@react-navigation/native';
import { useEffect, useRef, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAsyncResource } from '../components/useAsyncResource';
import { formatRelativeDate } from '../profile/sections';
import { isMowJob } from './job';
import { mowRepository, propertyRepository } from './asyncStorageRepositories';
import { formatClockTime, formatDuration } from './format';
import type { RootTabScreenProps } from './navigation';
import BeforeYouMowCard, { SMALL_PHONE_HEIGHT } from './BeforeYouMowCard';
import { CHECKLIST_MAX, CHECKLIST_MAX_SMALL, HEAT_HOC_IN } from '../checklist/checklist';
import { loadChecklist } from '../checklist/loadChecklist';
import { mostRecentHoc } from './hoc';
import { takeLawnPhoto } from '../camera/lawnCamera';
import {
  activeDurationSeconds,
  finalize,
  isIdle,
  isPaused,
  isRunning as isTimerRunning,
  pause,
  resume,
  start as startTimer,
  type TimerState,
} from './mowSegments';
import { clearTimerState, saveTimerState } from './timerStorage';
import {
  getInProgressTimerState,
  publishTimerCleared,
  publishTimerState,
  useInProgressTimer,
} from './useInProgressTimer';
import {
  dismissFirstMowSheet,
  dismissOnboarding,
  hasLawn,
  isFirstMowSheetDismissed,
  isOnboardingDismissed,
  shouldShowFirstMowSheet,
  shouldShowOnboarding,
} from '../lawn/prompts';
import FirstMowSheet from './FirstMowSheet';
import { useTabBarClearance } from '../navigation/tabBarMetrics';
import { colors, spacing, typography } from '../theme';

type Props = RootTabScreenProps<'Mow'>;

export default function MowTimerScreen({ navigation }: Props) {
  // The shared in-progress store is the single source of truth for the timer
  // (segments + open interval). As a tab this screen stays mounted while the
  // user is elsewhere, so it must follow changes made off-screen: the banner's
  // Finish clears the store and this screen returns to Ready. The store
  // hydrates from storage once (a restored running or paused mow shows up here).
  const { state: timer } = useInProgressTimer();
  // The banner never shows on this tab, so only the bar needs clearing.
  const tabBarClearance = useTabBarClearance({ banner: false });
  const insets = useSafeAreaInsets();
  const focused = useIsFocused();
  // The Ready sub line ("Last mow 5 days ago") reads the log through the
  // repository, refreshed on focus so a just-saved mow shows up. It is a nicety:
  // a failed read never blocks starting a mow, the line is just omitted.
  const lastMows = useAsyncResource(() => mowRepository.listMows());
  const lastMowsFailed = lastMows.status === 'error';
  useEffect(() => {
    // Omitted from the UI, but never from the logs.
    if (lastMowsFailed && __DEV__) {
      console.warn(`[mow] could not read the last mow for the Ready line: ${String(lastMows.error)}`);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastMowsFailed]);
  // Bumped by the cosmetic interval purely to trigger re-renders.
  const [, setTick] = useState(0);
  // First-mow coaching sheet: shown on the first Start, but never stacked on the
  // lawn onboarding. The gate flags are loaded alongside onboarding below; the
  // ref defaults suppress the sheet until they load.
  const [firstMowSheetVisible, setFirstMowSheetVisible] = useState(false);
  const firstMowGateRef = useRef({ onboardingActive: true, firstMowSheetDismissed: true });
  const running = isTimerRunning(timer);
  const paused = isPaused(timer);
  const idle = !running && !paused;

  // First-launch onboarding: offer to trace the lawn. Skippable, and once the
  // user draws one or taps Skip it never shows again (D-002: optional polygon).
  useEffect(() => {
    let active = true;
    (async () => {
      const [property, dismissed, firstMowSheetDismissed] = await Promise.all([
        propertyRepository.getOrCreateDefault(),
        isOnboardingDismissed(),
        isFirstMowSheetDismissed(),
      ]);
      if (!active) return;
      const onboardingActive = shouldShowOnboarding({
        hasBoundary: hasLawn(property.zones),
        dismissed,
      });
      // Record the gate for the first-mow sheet so a first Start can decide
      // synchronously without re-hitting storage (and never stack on onboarding).
      firstMowGateRef.current = { onboardingActive, firstMowSheetDismissed };
      if (!onboardingActive) return;
      Alert.alert(
        'Welcome to Klippa',
        'Trace your lawn to unlock area and efficiency stats. You can always do this later from the Lawn tab.',
        [
          {
            text: 'Skip',
            style: 'cancel',
            onPress: () => {
              void dismissOnboarding();
            },
          },
          {
            text: 'Draw my lawn',
            onPress: () => {
              void dismissOnboarding();
              navigation.navigate('LawnDraw', {
                propertyId: property.id,
                mode: 'create',
              });
            },
          },
        ],
      );
    })();
    return () => {
      active = false;
    };
  }, [navigation]);

  // Cosmetic 1s interval ONLY while running AND this tab is focused: a paused
  // timer's display is frozen, and the hidden (still mounted) Mow tab does not
  // re-render every second. All elapsed time is derived from timestamps, so a
  // skipped tick loses no time (D-011); refocusing re-renders with the truth.
  useEffect(() => {
    if (!running || !focused) return;
    const id = setInterval(() => setTick((t) => t + 1), 1000);
    return () => clearInterval(id);
  }, [running, focused]);

  // Each transition publishes to the shared store (this screen, the banner,
  // and Home re-render from it) AND persists, so a crash/kill restores the exact
  // running-or-paused state. Handlers read the current `timer` closure.
  const apply = (next: TimerState) => {
    publishTimerState(next);
    void saveTimerState(next);
  };
  const handleStart = () => {
    // The Before you mow card's height of cut starts at the last mow's (D-113).
    const hoc = mostRecentHoc(lastMows.data ?? []);
    const started = startTimer(Date.now());
    apply(hoc === undefined ? started : { ...started, hocInches: hoc });
    const { onboardingActive, firstMowSheetDismissed } = firstMowGateRef.current;
    if (shouldShowFirstMowSheet({ onboardingActive, firstMowSheetDismissed })) {
      setFirstMowSheetVisible(true);
      firstMowGateRef.current.firstMowSheetDismissed = true; // never reshow this session
      void dismissFirstMowSheet(); // persist so it never returns
    }
  };
  const handlePause = () => apply(pause(timer, Date.now()));
  const handleResume = () => apply(resume(timer, Date.now()));

  // Before you mow card (D-113). Each change reads the store's current state,
  // not the render closure, because the camera can be open for a while and the
  // banner or a Pause may have moved the timer meanwhile.
  const [staging, setStaging] = useState(false);
  const applyBefore = (patch: Partial<TimerState>) => {
    const current = getInProgressTimerState();
    if (isIdle(current)) return;
    apply({ ...current, ...patch });
  };
  const release = (uri: string | undefined) => {
    mowRepository.releaseStagedPhoto(uri).catch((e: unknown) => {
      if (__DEV__) console.warn(`[mow] could not delete a staged Before photo: ${String(e)}`);
    });
  };
  const takeBeforePhoto = async () => {
    if (staging) return;
    setStaging(true);
    try {
      // A new mow: every stored session is earlier, so no context is needed.
      const picked = await takeLawnPhoto('before');
      if (!picked) return;
      let staged: string;
      try {
        staged = await mowRepository.stageBeforePhoto(picked);
      } catch (e) {
        if (__DEV__) console.warn(`[mow] could not stage a Before photo: ${String(e)}`);
        Alert.alert('Could not save photo', 'Please try again.');
        return;
      }
      const current = getInProgressTimerState();
      if (isIdle(current)) {
        // The mow was finished from the banner while the camera was open.
        release(staged);
        return;
      }
      const previous = current.beforePhotoUri;
      apply({ ...current, beforePhotoUri: staged });
      if (previous && previous !== staged) release(previous);
    } finally {
      setStaging(false);
    }
  };
  const handleBeforePhotoOptions = () => {
    Alert.alert('Before photo', undefined, [
      { text: 'Retake', onPress: () => void takeBeforePhoto() },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: () => {
          const current = getInProgressTimerState();
          const previous = current.beforePhotoUri;
          if (!isIdle(current)) {
            const { beforePhotoUri: _drop, ...rest } = current;
            apply(rest);
          }
          release(previous);
        },
      },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };
  const handleHocChange = (value: number | undefined) => {
    const current = getInProgressTimerState();
    if (isIdle(current)) return;
    // Cleared is kept as null so Save mow opens unset, not on the last mow's.
    // An unchecked heat item drops once the deck is raised to it by hand; a
    // checked one is unchecked if the deck is then lowered below it, so the
    // mow never records a tall cut it did not get.
    const checklist =
      value !== undefined && value >= HEAT_HOC_IN
        ? current.checklist?.filter((i) => i.id !== 'heat_hoc' || i.checked)
        : current.checklist?.map((i) => {
            if (i.id !== 'heat_hoc' || !i.checked) return i;
            const { hocFrom: _drop, ...rest } = i;
            return { ...rest, checked: false };
          });
    apply({
      ...current,
      hocInches: value ?? null,
      ...(checklist !== undefined ? { checklist } : {}),
    });
  };
  // A Start tapped before the last mows were read seeds nothing; fill the
  // card's height of cut once they arrive, unless it was set or cleared since.
  const lastHoc = mostRecentHoc(lastMows.data ?? []);
  useEffect(() => {
    if (lastHoc === undefined) return;
    const current = getInProgressTimerState();
    if (isIdle(current) || current.hocInches !== undefined) return;
    apply({ ...current, hocInches: lastHoc });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastHoc]);
  // A skipped card stores nothing: its checked items are dropped too (D-117),
  // and a height of cut a checked item set goes back to what it replaced.
  const handleSkipBefore = () => {
    const current = getInProgressTimerState();
    const restore = current.checklist?.find((i) => i.checked && i.hocFrom !== undefined);
    applyBefore({
      beforeSkipped: true,
      checklist: [],
      ...(restore ? { hocInches: restore.hocFrom } : {}),
    });
  };

  // Smart checklists (D-117): computed once, when the card first shows for this
  // mow and the screen's log read has settled (so the height of cut is seeded
  // first; loadChecklist reads the log again itself, fresh), then
  // kept with the timer so a relaunch shows the same list.
  const { height: windowHeight } = useWindowDimensions();
  const checklistMax = windowHeight < SMALL_PHONE_HEIGHT ? CHECKLIST_MAX_SMALL : CHECKLIST_MAX;
  // The load in flight, if any (a token, so a stale load never clears a newer one).
  const computingChecklistRef = useRef<object | null>(null);
  // Bumped when a list arrives for a mow that has since been finished, so the
  // mow started meanwhile gets its own.
  const [checklistRetry, setChecklistRetry] = useState(0);
  const needsChecklist = !idle && !timer.beforeSkipped && timer.checklist === undefined;
  const mowsSettled = lastMows.status === 'success' || lastMows.status === 'error';
  useEffect(() => {
    if (!needsChecklist || !mowsSettled || computingChecklistRef.current) return;
    const token = {};
    computingChecklistRef.current = token;
    const startedFor = getInProgressTimerState();
    loadChecklist({
      now: Date.now(),
      hocInches: startedFor.hocInches,
      max: checklistMax,
    })
      .then((items) => {
        const current = getInProgressTimerState();
        // Finished, skipped, or already listed meanwhile: nothing to add. A
        // different mow (finished and restarted) computes its own list.
        if (isIdle(current) || current.beforeSkipped || current.checklist !== undefined) return;
        if (firstStart(current) !== firstStart(startedFor)) {
          computingChecklistRef.current = null; // before the rerun this triggers
          setChecklistRetry((n) => n + 1);
          return;
        }
        apply({ ...current, checklist: items.map((item) => ({ ...item, checked: false })) });
      })
      .catch((e: unknown) => {
        if (__DEV__) console.warn(`[mow] could not build the checklist: ${String(e)}`);
      })
      .finally(() => {
        if (computingChecklistRef.current === token) computingChecklistRef.current = null;
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [needsChecklist, mowsSettled, checklistRetry]);

  // Checking rule 1 or 2 raises the height of cut to the one it names (never
  // lowers it); unchecking puts back the value it replaced. Other items only flip.
  const handleToggleCheck = (id: string) => {
    const current = getInProgressTimerState();
    if (isIdle(current) || !current.checklist) return;
    let hocInches = current.hocInches;
    const checklist = current.checklist.map((item) => {
      if (item.id !== id) return item;
      if (!item.checked) {
        const before = current.hocInches ?? null;
        if (item.hocTo === undefined || (before !== null && before >= item.hocTo)) {
          return { ...item, checked: true };
        }
        hocInches = item.hocTo;
        return { ...item, checked: true, hocFrom: before };
      }
      const { hocFrom, ...rest } = item;
      if (hocFrom !== undefined) hocInches = hocFrom;
      return { ...rest, checked: false };
    });
    apply({ ...current, checklist, hocInches });
  };

  const handleFinish = () => {
    // Collapse the segments into a draft and hand it to Save: reset the shared
    // store (so this screen returns to Ready) and clear the persisted timer.
    // Finishing is safe while paused (no open interval to close).
    const draft = finalize(timer, Date.now());
    publishTimerCleared();
    clearTimerState().catch((e: unknown) => {
      if (__DEV__) console.warn(`[mow] could not clear the finished timer: ${String(e)}`);
    });
    navigation.navigate('SaveMow', { draft });
  };

  const now = Date.now();
  const elapsed = formatDuration(activeDurationSeconds(timer, now));
  const status = running ? 'MOWING' : paused ? 'PAUSED' : 'READY TO MOW';
  const spokenStatus = running ? 'Mowing' : paused ? 'Paused' : 'Ready to mow';

  // One sub line per state. Ready reads off the newest mow (listMows is
  // newest-first; another job is not a mow, so it is skipped) and is simply
  // omitted with no mows or while the read is out.
  const lastMow = lastMows.data?.find((m) => isMowJob(m));
  const subLine = running
    ? `Started ${formatClockTime(timer.segments[0]?.startedAt ?? timer.runningSince ?? now)}`
    : paused
      ? 'Time is not counting'
      : lastMow
        ? `Last mow ${formatRelativeDate(lastMow.startedAt, now)}`
        : null;

  return (
    // No header and no cards: the readout is centered on the ground and the
    // controls sit above the floating tab bar, which takes no layout space.
    <View
      style={[styles.container, { paddingTop: insets.top, paddingBottom: tabBarClearance }]}
    >
      <View style={styles.readout}>
        <View style={styles.statusRow} accessible accessibilityLabel={spokenStatus}>
          {!idle && (
            <View
              testID="status-pip"
              style={[styles.pip, running ? styles.pipLive : styles.pipPaused]}
            />
          )}
          <Text style={styles.status}>{status}</Text>
        </View>
        <Text
          style={styles.time}
          numberOfLines={1}
          adjustsFontSizeToFit
          accessibilityLabel={`Elapsed ${elapsed}`}
        >
          {elapsed}
        </Text>
        {subLine !== null && <Text style={styles.subLine}>{subLine}</Text>}
        {!idle && !timer.beforeSkipped && (
          <BeforeYouMowCard
            photoUri={timer.beforePhotoUri}
            hocInches={timer.hocInches ?? undefined}
            onTakePhoto={() => void takeBeforePhoto()}
            onPhotoOptions={handleBeforePhotoOptions}
            onHocChange={handleHocChange}
            onSkip={handleSkipBefore}
            busy={staging}
            checklist={timer.checklist}
            onToggleCheck={handleToggleCheck}
          />
        )}
      </View>

      <View style={styles.controls}>
        {idle && (
          <>
            <CircleButton label="Start" tone="primary" size={SINGLE_SIZE} onPress={handleStart} />
            <Text style={styles.hint}>
              Keep your phone or watch on you so we can count steps.
            </Text>
          </>
        )}
        {running && (
          <CircleButton label="Pause" tone="ink" size={SINGLE_SIZE} onPress={handlePause} />
        )}
        {paused && (
          <View style={styles.pair}>
            <CircleButton label="Resume" tone="outline" size={PAIR_SIZE} onPress={handleResume} />
            <CircleButton label="Finish" tone="primary" size={PAIR_SIZE} onPress={handleFinish} />
          </View>
        )}
      </View>

      <FirstMowSheet
        visible={firstMowSheetVisible}
        onDismiss={() => setFirstMowSheetVisible(false)}
      />
    </View>
  );
}

/** When a mow first started: tells one mow's timer state from the next one's. */
function firstStart(state: TimerState): number | null {
  return state.segments[0]?.startedAt ?? state.runningSince;
}

/** Diameter of a lone control (Start, Pause) and of the paused pair. */
const SINGLE_SIZE = 112;
const PAIR_SIZE = 100;

type CircleTone = 'primary' | 'ink' | 'outline';

/** A round record control. `outline` is the quiet one: surface fill, outline edge. */
function CircleButton({
  label,
  tone,
  size,
  onPress,
}: {
  label: string;
  tone: CircleTone;
  size: number;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [
        styles.circle,
        { width: size, height: size, borderRadius: size / 2 },
        tone === 'primary' && styles.circlePrimary,
        tone === 'ink' && styles.circleInk,
        tone === 'outline' && styles.circleOutline,
        pressed && (tone === 'primary' ? styles.circlePrimaryPressed : styles.pressed),
      ]}
    >
      <Text
        style={[styles.circleLabel, tone === 'outline' && styles.circleLabelOutline]}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {label}
      </Text>
    </Pressable>
  );
}

const PIP_SIZE = 8;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  readout: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  pip: { width: PIP_SIZE, height: PIP_SIZE, borderRadius: PIP_SIZE / 2 },
  pipLive: { backgroundColor: colors.primary },
  pipPaused: { backgroundColor: colors.textMuted },
  status: {
    fontSize: typography.caption,
    fontWeight: '600',
    color: colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 1.5,
  },
  time: {
    alignSelf: 'stretch',
    textAlign: 'center',
    fontSize: typography.timer,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    color: colors.ink,
    marginTop: spacing.xs,
  },
  subLine: {
    fontSize: typography.bodySmall,
    color: colors.textSecondary,
    marginTop: spacing.xs,
  },
  controls: {
    alignItems: 'center',
    paddingHorizontal: spacing.xl,
    gap: spacing.lg,
  },
  pair: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xl,
  },
  hint: {
    fontSize: typography.caption,
    lineHeight: 18,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  circle: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.sm,
  },
  circlePrimary: { backgroundColor: colors.primary },
  circlePrimaryPressed: { backgroundColor: colors.primaryPressed },
  circleInk: { backgroundColor: colors.ink },
  circleOutline: {
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.outline,
  },
  pressed: { opacity: 0.8 },
  circleLabel: {
    color: colors.textOnColor,
    fontSize: typography.recordControl,
    fontWeight: '600',
  },
  circleLabelOutline: { color: colors.ink },
});
