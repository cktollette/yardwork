import type { Stats } from '../stats/deriveStats';
import { SEGMENT_SEPARATOR } from './profileHeader';

/**
 * Pure subtitle builders for the Profile sections list. ASCII only; multi-part
 * subtitles join with SEGMENT_SEPARATOR (" - "). Each has an explicit empty state.
 */

const MS_PER_DAY = 86_400_000;

/** Coarse relative date for "Last mow: ...". `now` injected for determinism. */
export function formatRelativeDate(epochMs: number, now: number): string {
  const days = Math.floor((now - epochMs) / MS_PER_DAY);
  if (days <= 0) return 'today';
  if (days === 1) return 'yesterday';
  if (days < 7) return `${days} days ago`;
  const weeks = Math.floor(days / 7);
  if (weeks < 5) return weeks === 1 ? '1 week ago' : `${weeks} weeks ago`;
  const months = Math.floor(days / 30);
  return months <= 1 ? '1 month ago' : `${months} months ago`;
}

/**
 * Statistics row: "N mows - X.Xh" ("1 mow - 0.6h"), or an empty state. A log that holds only
 * leaf cleanups has hours and no mows: it reads "0 mows - X.Xh", not empty.
 */
export function statisticsSubtitle(stats: Pick<Stats, 'lifetimeMows' | 'lifetimeHours'>): string {
  if (stats.lifetimeMows === 0 && stats.lifetimeHours <= 0) return 'No mows yet';
  const mows = `${stats.lifetimeMows} ${stats.lifetimeMows === 1 ? 'mow' : 'mows'}`;
  return [mows, `${stats.lifetimeHours.toFixed(1)}h`].join(SEGMENT_SEPARATOR);
}

/**
 * Mows row (it opens the Log): "Last mow: <relative>", or an empty state. With
 * no mow but a leaf cleanup in the log, it names that instead of reading empty.
 */
export function mowsSubtitle(
  lastMowStartedAt: number | null,
  now: number,
  lastLeafCleanupStartedAt: number | null = null,
): string {
  if (lastMowStartedAt != null) {
    return `Last mow: ${formatRelativeDate(lastMowStartedAt, now)}`;
  }
  if (lastLeafCleanupStartedAt != null) {
    return `Last leaf cleanup: ${formatRelativeDate(lastLeafCleanupStartedAt, now)}`;
  }
  return 'No mows yet';
}

/** My Lawn row: "N zones - X sq ft", or an empty state. */
export function myLawnSubtitle(zoneCount: number, areaSqFt: number): string {
  if (zoneCount === 0) return 'No lawn drawn yet';
  const zones = `${zoneCount} ${zoneCount === 1 ? 'zone' : 'zones'}`;
  const area = `${Math.round(areaSqFt).toLocaleString()} sq ft`;
  return [zones, area].join(SEGMENT_SEPARATOR);
}

/** Garage row: "N pieces", or an empty state. */
export function garageSubtitle(count: number): string {
  if (count === 0) return 'Garage is empty';
  return `${count} ${count === 1 ? 'piece' : 'pieces'}`;
}
