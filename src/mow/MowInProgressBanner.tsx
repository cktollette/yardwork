import { useNavigation, useNavigationState } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { formatDuration } from './format';
import { activeDurationSeconds, finalize, isRunning, isPaused } from './mowSegments';
import type { RootStackParamList } from './navigation';
import { clearTimerState } from './timerStorage';
import { publishTimerCleared, useInProgressTimer } from './useInProgressTimer';
import {
  BANNER_GAP,
  BANNER_HEIGHT,
  TAB_BAR_BOTTOM_GAP,
  TAB_BAR_HEIGHT,
  TAB_BAR_INSET,
} from '../navigation/tabBarMetrics';
import { colors, radii, shadows, spacing, typography } from '../theme';

/** The slice of navigation state the banner reads; loose so it accepts partial state. */
type RouteLike = {
  name: string;
  params?: unknown;
  state?: { index?: number; routes: { name: string }[] };
};

/**
 * Name of the focused tab, read from the FOCUSED root route (`routes[index]`).
 * Never search for the first `Tabs` route: if a second one is ever stacked,
 * the buried one is stale. Before the focused Tabs route has reported nested
 * state, fall back to its `screen` param (a `popTo('Tabs', { screen })` in
 * flight) and then to Home, the initial tab. When a pushed screen is focused
 * there is no focused tab: returns undefined.
 */
export function focusedTabName(state: {
  index: number;
  routes: readonly RouteLike[];
}): string | undefined {
  const focused = state.routes[state.index];
  if (focused?.name !== 'Tabs') return undefined;
  const nested = focused.state;
  if (nested && nested.routes.length > 0) {
    return nested.routes[nested.index ?? 0]?.name ?? 'Home';
  }
  const screen = (focused.params as { screen?: unknown } | undefined)?.screen;
  return typeof screen === 'string' ? screen : 'Home';
}

/**
 * An ink capsule floating just above the tab bar while a mow is in progress
 * (running or paused). It reads the shared in-progress store, so it reflects
 * the live timer and is cleared only by Finish. Tapping the bar opens the Mow
 * tab; "Finish" ends the mow into the save flow from anywhere.
 *
 * Accessibility: the capsule itself is a plain container holding two SIBLING
 * buttons (open the timer, Finish). Nesting Finish inside one big button would
 * hide it from VoiceOver.
 *
 * It hides on the Mow tab (that screen IS the timer) and under any screen
 * pushed over the tabs.
 */
export default function MowInProgressBanner() {
  const navigation =
    useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { loaded, state } = useInProgressTimer();
  // The banner is mounted beside the tab navigator, so its nearest navigator is
  // the ROOT stack. Suppress it whenever any screen is pushed over the tabs
  // (SaveMow, MowDetail, ...) so it never sits, or ticks, under another flow.
  const topRoute = useNavigationState((s) => s.routes[s.index]?.name);
  const focusedTab = useNavigationState((s) =>
    focusedTabName({ index: s.index, routes: s.routes as RouteLike[] }),
  );
  const [, setTick] = useState(0);

  const running = isRunning(state);
  const paused = isPaused(state);
  const covered = topRoute !== 'Tabs';
  const onMowTab = focusedTab === 'Mow';
  const visible = loaded && (running || paused) && !covered && !onMowTab;

  // Tick once a second only while running AND visible, so the elapsed display
  // advances; a paused (or hidden) bar is static. The tick only re-renders:
  // elapsed time is always derived from timestamps (D-011).
  useEffect(() => {
    if (!running || !visible) return;
    const id = setInterval(() => setTick((t) => t + 1), 1000);
    return () => clearInterval(id);
  }, [running, visible]);

  if (!visible) return null;

  const elapsed = formatDuration(activeDurationSeconds(state, Date.now()));

  const onFinish = () => {
    const draft = finalize(state, Date.now());
    clearTimerState().catch((e: unknown) => {
      if (__DEV__) console.warn(`[mow] could not clear the finished timer: ${String(e)}`);
    });
    publishTimerCleared();
    navigation.navigate('SaveMow', { draft });
  };

  return (
    <View testID="mow-in-progress-banner" style={styles.bar}>
      <Pressable
        onPress={() => navigation.navigate('Tabs', { screen: 'Mow' })}
        accessibilityRole="button"
        accessibilityLabel={`Open mow timer. ${paused ? 'Paused' : 'Mowing'}, ${elapsed}`}
        testID="mow-in-progress-open"
        style={({ pressed }) => [styles.open, pressed && styles.pressed]}
      >
        <View
          testID="mow-in-progress-pip"
          style={[styles.pip, paused ? styles.pipPaused : styles.pipLive]}
        />
        <Text style={styles.status}>{paused ? 'PAUSED' : 'MOWING'}</Text>
        <Text style={styles.elapsed}>{elapsed}</Text>
      </Pressable>
      <Pressable
        onPress={onFinish}
        accessibilityRole="button"
        accessibilityLabel="Finish mow"
        hitSlop={8}
        style={({ pressed }) => [styles.finish, pressed && styles.pressed]}
      >
        <Text style={styles.finishText}>Finish</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: 'absolute',
    // Measured from the physical bottom edge, like the tab bar it floats above.
    bottom: TAB_BAR_BOTTOM_GAP + TAB_BAR_HEIGHT + BANNER_GAP,
    left: TAB_BAR_INSET,
    right: TAB_BAR_INSET,
    height: BANNER_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.ink,
    borderRadius: BANNER_HEIGHT / 2,
    paddingRight: spacing.sm,
    ...shadows.floating,
  },
  // Fills the capsule up to the Finish pill, so a tap anywhere on the bar
  // outside Finish opens the timer.
  open: {
    flex: 1,
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingLeft: spacing.lg + spacing.xs,
  },
  pressed: { opacity: 0.8 },
  pip: { width: 8, height: 8, borderRadius: 4 },
  // Dark chrome takes greenLight (primary reads muddy on ink).
  pipLive: { backgroundColor: colors.greenLight },
  pipPaused: { backgroundColor: colors.textMuted },
  status: {
    color: colors.textOnColor,
    opacity: 0.8,
    fontSize: typography.micro,
    fontWeight: '600',
    letterSpacing: 1,
  },
  elapsed: {
    color: colors.textOnColor,
    fontSize: typography.body,
    fontVariant: ['tabular-nums'],
    fontWeight: '600',
    marginLeft: spacing.xs,
  },
  finish: {
    backgroundColor: colors.greenLight,
    borderRadius: radii.pill,
    height: 36,
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
  },
  finishText: {
    color: colors.ink,
    fontSize: typography.caption,
    fontWeight: '600',
  },
});
