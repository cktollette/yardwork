/**
 * Analytics boundary (D-093, D-097).
 *
 * All analytics and crash reporting goes through this interface. Screens and
 * app wiring depend on THIS type and the typed events below, never on `fetch`
 * or on anything PostHog-specific, so the provider can be swapped without
 * touching the rest of the app.
 *
 * What may leave the device is fixed by the published privacy policy
 * (`site/privacy.html`, "Usage analytics and crash reports"). The event types
 * here are the whole vocabulary: an event that is not in `AnalyticsEvent`
 * cannot be sent. Properties are counts and categories only. Never add a
 * property that carries typed text, a photo, lawn geometry, a coordinate, a
 * place name, or an Apple Health number. If a new event needs something the
 * policy does not cover, the policy changes first (site track).
 */

/** Properties of `mow_saved`: the one event the product metric is built on. */
export interface MowSavedProperties {
  /** What the session was. A leaf cleanup or a pre-emergent is not a mow (D-096). */
  job: 'mow' | 'leaf_cleanup' | 'pre_emergent';
  /** Whether a before or after photo is attached. Never the photo or its name. */
  has_photo: boolean;
  /** Tools used on a mow, or methods used on a leaf cleanup. A count only. */
  tool_count: number;
  /** Whether a height of cut was recorded. Never the height. */
  has_hoc: boolean;
  /** Whether a note was typed. Never the note. */
  has_notes: boolean;
}

/**
 * Properties of `card_shared` (D-123): sent when the iOS share sheet was shown
 * for a share card. Categories only.
 */
export interface CardSharedProperties {
  /** The card size picked on the share sheet. */
  format: 'square' | 'story';
  /** What the card is of. Never its numbers, tools, or date. */
  kind: 'mow' | 'leaf_cleanup' | 'pre_emergent' | 'season_recap';
  /** Whether the card used the session's After photo. Never the photo or its name. */
  photo: boolean;
}

/**
 * Properties of `first_run_finished` (D-129): sent once when the first-run
 * flow closes, finished or skipped. Which answers exist, never the answers'
 * places (no zone, no grass type, no area).
 */
export interface FirstRunFinishedProperties {
  goal: 'schedule' | 'weeds' | 'numbers' | 'healthy' | 'none';
  zone_set: boolean;
  grass_set: boolean;
  traced: boolean;
  logged_past_mow: boolean;
}

/** Every event the app can send. One entry per event; add here or not at all. */
export type AnalyticsEvent =
  | { name: 'Application Opened'; properties: { from_background: boolean } }
  | { name: 'mow_saved'; properties: MowSavedProperties }
  | { name: 'card_shared'; properties: CardSharedProperties }
  | { name: 'first_run_finished'; properties: FirstRunFinishedProperties }
  | { name: 'lawn_traced'; properties: { from: 'first_run' | 'lawn_tab' } }
  | { name: '$screen'; properties: { $screen_name: string } };

/** How an error reached the reporter. */
export type ExceptionMechanism = 'global_handler' | 'unhandled_rejection';

export interface ExceptionContext {
  /** True when the app cannot continue (an uncaught fatal JS error). */
  fatal: boolean;
  mechanism: ExceptionMechanism;
}

export interface AnalyticsService {
  /**
   * Record a usage event. Fire-and-forget: never throws, never blocks, and a
   * failure to record must never affect what the user was doing.
   */
  track(event: AnalyticsEvent): void;
  /**
   * Record a crash or error report, scrubbed of logged content. Resolves once
   * the report is durable on disk (or immediately when analytics is off).
   * Never rejects.
   */
  captureException(error: unknown, context: ExceptionContext): Promise<void>;
  /** Send what is queued. Resolves when the attempt is over. Never rejects. */
  flush(): Promise<void>;
  /**
   * Apply the usage data switch (D-107). Off: nothing more is queued, the queue
   * on disk is deleted unsent, and the install ID is deleted. On: queue from the
   * next event. The caller saves the setting first. Never rejects.
   */
  setConsent(enabled: boolean): Promise<void>;
}
