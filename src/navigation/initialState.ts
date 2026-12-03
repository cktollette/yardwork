import type { InitialState } from '@react-navigation/native';
import type { TimerState } from '../mow/mowSegments';
import { shouldResumeTimer } from '../mow/useInProgressTimer';

/**
 * Cold-start navigation state. A mow in progress (running or paused) opens the
 * app on the Mow tab, so the user lands on the live timer with the tab bar
 * visible; the tab router fills in the other four tabs. Idle returns undefined:
 * the default state (Home tab).
 */
export function initialNavigationState(timer: TimerState): InitialState | undefined {
  if (!shouldResumeTimer(timer)) return undefined;
  return {
    index: 0,
    routes: [{ name: 'Tabs', state: { index: 0, routes: [{ name: 'Mow' }] } }],
  };
}
