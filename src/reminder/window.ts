import { seasonOpener } from '../mow/seasonOpener';
import type { JobRecord } from '../mow/job';

/**
 * The pre-emergent window by USDA hardiness zone (docs/design/pre-emergent.md,
 * section 3). Dates are for the `a` half of a zone; the `b` half opens and
 * closes 7 days earlier. A calendar estimate of when soil nears 55F, never a
 * soil reading. Pure, local time, no I/O.
 */

/** The reminder fires at 9:00 AM local on the open date. */
export const REMINDER_HOUR = 9;
/** The "window is open" row stays up this long after the window closes. */
export const OPEN_ROW_GRACE_DAYS = 14;

/** [month (0-based), day] pairs: opens, closes, for the `a` half. */
const WINDOWS: Record<number, [[number, number], [number, number]]> = {
  3: [
    [4, 15],
    [5, 5],
  ], // May 15 to Jun 5 (3 and colder)
  4: [
    [4, 1],
    [4, 25],
  ],
  5: [
    [3, 15],
    [4, 10],
  ],
  6: [
    [3, 1],
    [3, 25],
  ],
  7: [
    [2, 15],
    [3, 10],
  ],
  8: [
    [2, 1],
    [2, 25],
  ],
  9: [
    [1, 15],
    [2, 10],
  ],
  10: [
    [1, 1],
    [1, 25],
  ],
};

export interface PreEmergentWindow {
  /** Local midnight of the open date. */
  opensAt: number;
  /** Local midnight of the close date. */
  closesAt: number;
}

/** `8a` -> { zone: 8, half: 'a' }; anything off the 1a-13b list -> null. */
export function parseZone(zone: unknown): { zone: number; half: 'a' | 'b' } | null {
  if (typeof zone !== 'string') return null;
  const m = /^(\d{1,2})([ab])$/.exec(zone);
  if (!m) return null;
  const n = Number(m[1]);
  if (n < 1 || n > 13) return null;
  return { zone: n, half: m[2] as 'a' | 'b' };
}

/** The window for `zone` in `year`, or null (no zone, or 11 and warmer). */
export function preEmergentWindow(zone: unknown, year: number): PreEmergentWindow | null {
  const parsed = parseZone(zone);
  if (parsed === null || parsed.zone >= 11) return null;
  const [[om, od], [cm, cd]] = WINDOWS[Math.max(parsed.zone, 3)];
  const shift = parsed.half === 'b' ? 7 : 0;
  return {
    opensAt: new Date(year, om, od - shift).getTime(),
    closesAt: new Date(year, cm, cd - shift).getTime(),
  };
}

/** Whether a zone gets a reminder at all. */
export function zoneHasWindow(zone: unknown): boolean {
  return preEmergentWindow(zone, 2000) !== null;
}

function fireTime(window: PreEmergentWindow): number {
  const d = new Date(window.opensAt);
  d.setHours(REMINDER_HOUR, 0, 0, 0);
  return d.getTime();
}

/**
 * When the one reminder should fire, or null for no reminder. This year's open
 * date at 9:00 AM local, unless that has passed or this year's season opener
 * already exists (a pre-emergent is down, so the reminder is moot): then next
 * year's.
 */
export function reminderFireAt(
  zone: unknown,
  sessions: (JobRecord & { id?: string; startedAt: number })[],
  now: number,
): number | null {
  const year = new Date(now).getFullYear();
  const thisYear = preEmergentWindow(zone, year);
  if (thisYear === null) return null;
  const at = fireTime(thisYear);
  if (at > now && seasonOpener(sessions, now) === null) return at;
  return fireTime(preEmergentWindow(zone, year + 1)!);
}

/**
 * The "window is open" row shows through the close date plus 14 days, local:
 * this is the local midnight that ends that day (exclusive).
 */
export function openRowEndsAt(window: PreEmergentWindow): number {
  const d = new Date(window.closesAt);
  d.setDate(d.getDate() + OPEN_ROW_GRACE_DAYS + 1);
  return d.getTime();
}
