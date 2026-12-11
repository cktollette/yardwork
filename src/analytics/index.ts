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
export type { AnalyticsEvent, AnalyticsService, MowSavedProperties } from './AnalyticsService';
export { readConsent, writeConsent } from './consent';
export { mowSavedEvent } from './events';
export { activeScreenName } from './screenName';

/** Wired singleton: the app's AnalyticsService binding. A no-op outside a release build. */
export const analytics: AnalyticsService = new PostHogAnalyticsService({
  enabled: analyticsEnabled(),
  host: POSTHOG_HOST,
  token: POSTHOG_PROJECT_TOKEN,
});

/**
 * App-start wiring, split from the module body so it can be tested with a fake
 * service. Records the launch, installs the crash hooks, and follows the app
 * to the background (send what is queued) and back (a new open).
 * Returns a function that removes the AppState listener.
 */
export function startAnalytics(service: AnalyticsService): () => void {
  installErrorHandlers(service);
  service.track({ name: 'Application Opened', properties: { from_background: false } });
  // Also sends anything a previous launch queued and could not send.
  void service.flush();

  let wasBackground = false;
  const subscription = AppState.addEventListener('change', (status: AppStateStatus) => {
    if (status === 'background') {
      wasBackground = true;
      void service.flush();
    } else if (status === 'active' && wasBackground) {
      wasBackground = false;
      service.track({ name: 'Application Opened', properties: { from_background: true } });
    }
  });
  return () => subscription.remove();
}

/**
 * Start analytics for this launch. Does nothing outside a release build, or
 * when the usage data switch is off (D-107): no launch event, no flush, no
 * crash hooks.
 */
export function initAnalytics(): void {
  if (!analyticsEnabled()) return;
  void readConsent().then((on) => {
    if (on) startAnalytics(analytics);
  });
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
