import { AppState, type AppStateStatus } from 'react-native';
import type { AnalyticsService } from './AnalyticsService';
import { analyticsEnabled, POSTHOG_HOST, POSTHOG_PROJECT_TOKEN } from './config';
import { readConsent } from './consent';
import { installErrorHandlers } from './errorHandlers';
import { PostHogAnalyticsService } from './PostHogAnalyticsService';
import { activeScreenName } from './screenName';

/**
 * Analytics module barrel. Consumers import the interface, the event builders,
 * and the wired singleton from here, never the PostHog implementation.
 */
export type {
  AnalyticsEvent,
  AnalyticsService,
  CardSharedProperties,
  MowSavedProperties,
} from './AnalyticsService';
export { readConsent, writeConsent } from './consent';
export { cardSharedEvent, mowSavedEvent } from './events';
export { activeScreenName } from './screenName';

/** Wired singleton: the app's AnalyticsService binding. A no-op outside a release build. */
export const analytics: AnalyticsService = new PostHogAnalyticsService({
  enabled: analyticsEnabled(),
  host: POSTHOG_HOST,
  token: POSTHOG_PROJECT_TOKEN,
});

/**
 * The crash hooks and the background flush. Returns a function that removes the
 * AppState listener.
 */
function attach(service: AnalyticsService, onReopen: () => void): () => void {
  installErrorHandlers(service);
  let wasBackground = false;
  const subscription = AppState.addEventListener('change', (status: AppStateStatus) => {
    if (status === 'background') {
      wasBackground = true;
      void service.flush();
    } else if (status === 'active' && wasBackground) {
      wasBackground = false;
      onReopen();
    }
  });
  return () => subscription.remove();
}

/**
 * App-start wiring, split from the module body so it can be tested with a fake
 * service. Records the launch, installs the crash hooks, and follows the app
 * to the background (send what is queued) and back (a new open).
 * Returns a function that removes the AppState listener.
 */
export function startAnalytics(service: AnalyticsService): () => void {
  const opened = (fromBackground: boolean) =>
    service.track({ name: 'Application Opened', properties: { from_background: fromBackground } });
  const detach = attach(service, () => opened(true));
  opened(false);
  // Also sends anything a previous launch queued and could not send.
  void service.flush();
  return detach;
}

/** Whether this launch has wired analytics up (start, or resume after a switch on). */
let started = false;

/**
 * Start analytics for this launch. Does nothing outside a release build, or
 * when the usage data switch is off (D-107): no launch event, no flush, no
 * crash hooks. The hooks wait for the saved switch, so a crash in the first
 * moments of a launch is not reported.
 */
export function initAnalytics(
  service: AnalyticsService = analytics,
  enabled: boolean = analyticsEnabled(),
  consent: () => Promise<boolean> = readConsent,
): Promise<void> {
  if (!enabled) return Promise.resolve();
  return consent().then((on) => {
    if (on && !started) {
      started = true;
      startAnalytics(service);
    }
  });
}

/**
 * Apply the usage data switch after it is saved. Turned on in a launch that
 * started with it off, this installs the crash hooks and the background flush,
 * with no event marking the change.
 */
export async function applyConsent(
  on: boolean,
  service: AnalyticsService = analytics,
  enabled: boolean = analyticsEnabled(),
): Promise<void> {
  await service.setConsent(on);
  if (on && enabled && !started) {
    started = true;
    attach(service, () =>
      service.track({ name: 'Application Opened', properties: { from_background: true } }),
    );
  }
}

/** Test seam: forget that this launch started analytics. */
export function resetStartedForTests(): void {
  started = false;
}

/**
 * A NavigationContainer `onStateChange` / `onReady` handler that records a
 * `$screen` event each time the focused screen changes. Route names only.
 */
export function createScreenTracker(service: AnalyticsService): (state: unknown) => void {
  let last: string | undefined;
  return (state) => {
    const name = activeScreenName(state);
    if (!name || name === last) return;
    last = name;
    service.track({ name: '$screen', properties: { $screen_name: name } });
  };
}
