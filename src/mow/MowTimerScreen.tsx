import { useIsFocused } from '@react-navigation/native';
import { useEffect, useRef, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { propertyRepository } from './asyncStorageRepositories';
import { formatDuration } from './format';
import type { RootTabScreenProps } from './navigation';
import {
  activeDurationSeconds,
  finalize,
  isPaused,
  isRunning as isTimerRunning,
  pause,
  resume,
  start as startTimer,
  type TimerState,
} from './mowSegments';
import { clearTimerState, saveTimerState } from './timerStorage';
import {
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
import { colors, radii, spacing, typography } from '../theme';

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
  const focused = useIsFocused();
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
  // user draws one or taps Skip it never shows again (D-002 — optional polygon).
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
    apply(startTimer(Date.now()));
    const { onboardingActive, firstMowSheetDismissed } = firstMowGateRef.current;
    if (shouldShowFirstMowSheet({ onboardingActive, firstMowSheetDismissed })) {
      setFirstMowSheetVisible(true);
      firstMowGateRef.current.firstMowSheetDismissed = true; // never reshow this session
      void dismissFirstMowSheet(); // persist so it never returns
    }
  };
  const handlePause = () => apply(pause(timer, Date.now()));
  const handleResume = () => apply(resume(timer, Date.now()));

  const handleFinish = () => {
    // Collapse the segments into a draft and hand it to Save: reset the shared
    // store (so this screen returns to Ready) and clear the persisted timer.
    // Finishing is safe while paused (no open interval to close).
    const draft = finalize(timer, Date.now());
    publishTimerCleared();
    void clearTimerState();
    navigation.navigate('SaveMow', { draft });
  };

  const elapsed = formatDuration(activeDurationSeconds(timer, Date.now()));
  const label = running ? 'Mowing' : paused ? 'Paused' : 'Ready to mow';

  return (
    // Centered above the floating tab bar, which takes no layout space.
    <View style={[styles.container, { paddingBottom: tabBarClearance }]}>
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.time} accessibilityLabel={`Elapsed ${elapsed}`}>
        {elapsed}
      </Text>

      {idle ? (
        <Pressable
          onPress={handleStart}
          style={({ pressed }) => [styles.button, styles.start, pressed && styles.pressed]}
          accessibilityRole="button"
          accessibilityLabel="Start"
        >
          <Text style={styles.buttonText}>Start</Text>
        </Pressable>
      ) : (
        <View style={styles.controls}>
          {/* The green button toggles momentum (Pause/Resume); Finish (outline)
              ends the mow into the save flow and is available in both states. */}
          <Pressable
            onPress={running ? handlePause : handleResume}
            style={({ pressed }) => [styles.button, styles.start, pressed && styles.pressed]}
            accessibilityRole="button"
            accessibilityLabel={running ? 'Pause' : 'Resume'}
          >
            <Text style={styles.buttonText}>{running ? 'Pause' : 'Resume'}</Text>
          </Pressable>
          <Pressable
            onPress={handleFinish}
            style={({ pressed }) => [styles.button, styles.secondary, pressed && styles.pressed]}
            accessibilityRole="button"
            accessibilityLabel="Finish"
          >
            <Text style={[styles.buttonText, styles.secondaryText]}>Finish</Text>
          </Pressable>
        </View>
      )}

      <FirstMowSheet
        visible={firstMowSheetVisible}
        onDismiss={() => setFirstMowSheetVisible(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xxl,
  },
  label: {
    fontSize: typography.title,
    color: colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  time: {
    fontSize: typography.display,
    fontWeight: '200',
    fontVariant: ['tabular-nums'],
    color: colors.ink,
  },
  button: {
    paddingVertical: spacing.lg,
    paddingHorizontal: spacing.xxl,
    borderRadius: radii.pill,
  },
  start: { backgroundColor: colors.primary },
  secondary: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  secondaryText: { color: colors.ink },
  controls: {
    flexDirection: 'row',
    gap: spacing.lg,
    alignItems: 'center',
  },
  pressed: { opacity: 0.8 },
  buttonText: {
    color: colors.textOnColor,
    fontSize: typography.heading,
    fontWeight: '600',
  },
});
