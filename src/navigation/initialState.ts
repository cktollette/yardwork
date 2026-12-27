import type { InitialState } from '@react-navigation/native';
import type { TimerState } from '../mow/mowSegments';
import { shouldResumeTimer } from '../mow/useInProgressTimer';

/**
 * Cold-start navigation state. A mow in progress (running or paused) opens the
 * app on the Mow tab, so the user lands on the live timer with the tab bar
 * visible; the tab router fills in the other four tabs. A new install that
 * passes the first-run gate (D-129) opens the first-run flow over the tabs.
 * Otherwise undefined: the default state (Home tab).
 */
export function initialNavigationState(
  timer: TimerState,
  showFirstRun = false,
): InitialState | undefined {
  if (shouldResumeTimer(timer)) {
    return {
      index: 0,
      routes: [{ name: 'Tabs', state: { index: 0, routes: [{ name: 'Mow' }] } }],
    };
  }
  if (showFirstRun) {
    return { index: 1, routes: [{ name: 'Tabs' }, { name: 'FirstRun' }] };
  }
  return undefined;
}
