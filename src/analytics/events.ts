import type { AnalyticsEvent, MowSavedProperties } from './AnalyticsService';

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
  return typeof value === 'string' && value.length > 0;
}

/**
 * Reduce a saved session to counts and categories. Reads the record, returns
 * nothing from it verbatim: no note text, no photo URI, no height, no zone.
 */
export function mowSavedProperties(mow: MowSavedSource): MowSavedProperties {
  const isLeaf = mow.job === 'leaf_cleanup';
  return {
    job: isLeaf ? 'leaf_cleanup' : 'mow',
    has_photo: isNonEmptyString(mow.beforePhotoUri) || isNonEmptyString(mow.afterPhotoUri),
    tool_count: isLeaf ? count(mow.leafMethods) : count(mow.toolTypes),
    has_hoc: !isLeaf && typeof mow.hocInches === 'number',
    has_notes: isNonEmptyString(mow.notes),
  };
}

export function mowSavedEvent(mow: MowSavedSource): AnalyticsEvent {
  return { name: 'mow_saved', properties: mowSavedProperties(mow) };
}

/** Property keys each event may carry. Anything else is dropped. */
const ALLOWED_KEYS: Record<AnalyticsEvent['name'], readonly string[]> = {
  'Application Opened': ['from_background'],
  mow_saved: ['job', 'has_photo', 'tool_count', 'has_hoc', 'has_notes'],
  $screen: ['$screen_name'],
};

/**
 * A string value must look like an identifier: a category or a route name.
 * No spaces, dots, slashes, or commas, so it cannot hold a sentence, a
 * coordinate, a file path, or an address.
 */
const CATEGORY = /^[A-Za-z][A-Za-z0-9_]{0,39}$/;

/** Counts are small whole numbers. A decimal (a coordinate, a height) is dropped. */
const MAX_COUNT = 1000;

export type SafeValue = string | number | boolean;

/**
 * The properties of `event` that are safe to send, or `null` when the event
 * name is not one the app knows. Drops unknown keys and any value that is not
 * a boolean, a small whole number, or an identifier-like string.
 */
export function sanitize(event: {
  name: string;
  properties?: object;
}): Record<string, SafeValue> | null {
  if (!Object.prototype.hasOwnProperty.call(ALLOWED_KEYS, event.name)) return null;
  const allowed = ALLOWED_KEYS[event.name as AnalyticsEvent['name']];
  const out: Record<string, SafeValue> = {};
  const props = (event.properties ?? {}) as Record<string, unknown>;
  for (const key of allowed) {
    const value = props[key];
    if (typeof value === 'boolean') out[key] = value;
    else if (typeof value === 'number') {
      if (Number.isInteger(value) && value >= 0 && value <= MAX_COUNT) out[key] = value;
    } else if (typeof value === 'string') {
      if (CATEGORY.test(value)) out[key] = value;
    }
  }
  return out;
}
