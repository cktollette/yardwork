import type {
  AnalyticsEvent,
  CardSharedProperties,
  MowSavedProperties,
} from './AnalyticsService';
import { sessionJob } from '../mow/job';

/**
 * Pure builders and the runtime guard for usage events. No I/O.
 *
 * The types in AnalyticsService.ts are the first line of defence; `sanitize`
 * is the second. It runs on every event right before it is queued, so a
 * property that slips past the types (an `as` cast, a widened object) still
 * cannot carry content off the device.
 */

/** The minimal shape `mowSavedProperties` reads from a stored session. */
export interface MowSavedSource {
  job?: unknown;
  toolTypes?: unknown;
  leafMethods?: unknown;
  hocInches?: unknown;
  notes?: unknown;
  beforePhotoUri?: unknown;
  afterPhotoUri?: unknown;
}

function count(value: unknown): number {
  return Array.isArray(value) ? value.length : 0;
}

function isNonEmptyString(value: unknown): boolean {
  return typeof value === 'string' && value.trim().length > 0;
}

/**
 * Reduce a saved session to counts and categories. Reads the record, returns
 * nothing from it verbatim: no note text, no photo URI, no height, no zone.
 */
export function mowSavedProperties(mow: MowSavedSource): MowSavedProperties {
  // The job as a category only. A pre-emergent sends nothing of its product,
  // rate, or watered in (docs/design/pre-emergent.md).
  const job = sessionJob(mow);
  const isMow = job === 'mow';
  return {
    job,
    has_photo: isNonEmptyString(mow.beforePhotoUri) || isNonEmptyString(mow.afterPhotoUri),
    tool_count: Math.min(
      job === 'leaf_cleanup' ? count(mow.leafMethods) : isMow ? count(mow.toolTypes) : 0,
      20,
    ),
    has_hoc: isMow && typeof mow.hocInches === 'number' && Number.isFinite(mow.hocInches),
    has_notes: isNonEmptyString(mow.notes),
  };
}

export function mowSavedEvent(mow: MowSavedSource): AnalyticsEvent {
  return { name: 'mow_saved', properties: mowSavedProperties(mow) };
}

/** The minimal shape `cardSharedEvent` reads from a share card model. */
export interface CardSharedSource {
  kind: CardSharedProperties['kind'];
  backgroundPhotoUri: string | null;
}

/**
 * `card_shared` for a shown share sheet (D-123): the size, what the card is
 * of, and whether it used a photo. Nothing from the card's text or the photo.
 */
export function cardSharedEvent(
  format: CardSharedProperties['format'],
  card: CardSharedSource,
): AnalyticsEvent {
  return {
    name: 'card_shared',
    properties: { format, kind: card.kind, photo: card.backgroundPhotoUri !== null },
  };
}

/**
 * A string value must look like an identifier: a category or a route name.
 * No spaces, dots, slashes, or commas, so it cannot hold a sentence, a
 * coordinate, a file path, or an address.
 */
const CATEGORY = /^[A-Za-z][A-Za-z0-9_]{0,39}$/;

/** Most tools or methods one session can list. A larger number is not a count of them. */
const MAX_TOOL_COUNT = 20;

export type SafeValue = string | number | boolean;

type Check = (value: unknown) => boolean;

const isBoolean: Check = (v) => typeof v === 'boolean';
const oneOf =
  (...values: string[]): Check =>
  (v) =>
    typeof v === 'string' && values.includes(v);

/**
 * What each key of each event may hold. A key that is not listed is dropped,
 * and so is a listed key whose value fails its own check: a flag must be a
 * boolean, the job must be one of the two jobs, the count a small whole
 * number. `$screen_name` is a route name from our own navigator config.
 */
const SPEC: Record<AnalyticsEvent['name'], Record<string, Check>> = {
  'Application Opened': { from_background: isBoolean },
  mow_saved: {
    job: oneOf('mow', 'leaf_cleanup', 'pre_emergent'),
    has_photo: isBoolean,
    tool_count: (v) =>
      typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= MAX_TOOL_COUNT,
    has_hoc: isBoolean,
    has_notes: isBoolean,
  },
  card_shared: {
    format: oneOf('square', 'story'),
    kind: oneOf('mow', 'leaf_cleanup', 'pre_emergent', 'season_recap'),
    photo: isBoolean,
  },
  first_run_finished: {
    goal: oneOf('schedule', 'weeds', 'numbers', 'healthy', 'none'),
    zone_set: isBoolean,
    grass_set: isBoolean,
    traced: isBoolean,
    logged_past_mow: isBoolean,
  },
  lawn_traced: { from: oneOf('first_run', 'lawn_tab') },
  $screen: { $screen_name: (v) => typeof v === 'string' && CATEGORY.test(v) },
};

/**
 * The properties of `event` that are safe to send, or `null` when the event
 * name is not one the app knows.
 */
export function sanitize(event: {
  name: unknown;
  properties?: object;
}): Record<string, SafeValue> | null {
  if (typeof event.name !== 'string') return null;
  if (!Object.prototype.hasOwnProperty.call(SPEC, event.name)) return null;
  const spec = SPEC[event.name as AnalyticsEvent['name']];
  const out: Record<string, SafeValue> = {};
  const props = (event.properties ?? {}) as Record<string, unknown>;
  for (const [key, check] of Object.entries(spec)) {
    const value = props[key];
    if (check(value)) out[key] = value as SafeValue;
  }
  return out;
}
