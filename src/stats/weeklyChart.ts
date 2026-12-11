/**
 * Pure model for the Statistics chart: minutes logged in each of the last N
 * ISO weeks, ending with the week that contains `now`. No UI, no I/O; `now` is
 * injected so the output is deterministic.
 *
 * Weeks are the SAME weeks the streak counts in (isoWeekIndex: Monday based,
 * local time), and a session belongs to the week it started in. Every session counts,
 * leaf cleanups and pre-emergents included, exactly as the streak counts them: a week the streak
 * runs through is never drawn as an empty week.
 */

import { isoWeekIndex, type StatsMow } from './deriveStats';

const MS_PER_DAY = 86_400_000;
const MS_PER_WEEK = 7 * MS_PER_DAY;
/**
 * isoWeekIndex counts calendar Mondays on a UTC grid, and the epoch began on a
 * Thursday, so week `i`'s Monday is the UTC calendar date 4 days past `i`
 * whole weeks (1970-01-05 was the first Monday). Only used to find that date.
 */
const MONDAY_OFFSET_MS = 4 * MS_PER_DAY;

export const CHART_WEEKS = 12;

/**
 * Local midnight of week `index`'s Monday. Where a clock change skips midnight
 * (not in the US) this is 01:00; the index and label are still right.
 */
function localMonday(index: number): number {
  const calendar = new Date(index * MS_PER_WEEK + MONDAY_OFFSET_MS);
  return new Date(
    calendar.getUTCFullYear(),
    calendar.getUTCMonth(),
    calendar.getUTCDate(),
  ).getTime();
}

export interface ChartWeek {
  /** isoWeekIndex of this week. */
  weekIndex: number;
  /** Epoch ms of the week's Monday, 00:00 local. */
  startMs: number;
  /** Minutes logged in the week (fractional). 0 means no session. */
  minutes: number;
  /** True for the week that contains `now` (always the last entry). */
  current: boolean;
}

/** Oldest week first, the current week last. Always `weeks` entries. */
export function weeklyMinutes(
  sessions: Pick<StatsMow, 'startedAt' | 'durationSeconds'>[],
  now: number,
  weeks: number = CHART_WEEKS,
): ChartWeek[] {
  const currentWeek = isoWeekIndex(now);
  const first = currentWeek - (weeks - 1);
  const minutes = new Array<number>(weeks).fill(0);
  for (const s of sessions) {
    // Tolerant read: a malformed record adds nothing and never throws.
    if (!Number.isFinite(s.startedAt) || !Number.isFinite(s.durationSeconds)) continue;
    const slot = isoWeekIndex(s.startedAt) - first;
    if (slot < 0 || slot >= weeks) continue;
    minutes[slot] += Math.max(0, s.durationSeconds) / 60;
  }
  return minutes.map((m, i) => ({
    weekIndex: first + i,
    startMs: localMonday(first + i),
    minutes: m,
    current: i === weeks - 1,
  }));
}

const MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

/** The axis label for a week: its local Monday as "Sep 14". */
export function formatWeekStart(startMs: number): string {
  const d = new Date(startMs);
  return `${MONTHS[d.getMonth()]} ${d.getDate()}`;
}

/** Whole minutes for the chart's headline figure, e.g. "42 min". */
export function formatWeekMinutes(minutes: number): string {
  const safe = Number.isFinite(minutes) ? Math.max(0, Math.round(minutes)) : 0;
  return `${safe} min`;
}

/**
 * Bar heights in points for a chart `maxHeight` tall: the busiest week fills
 * it and the rest scale to it. A week with any time gets at least `minHeight`
 * so a short session still reads as a bar; a week with none is 0 (the caller
 * draws its stub).
 */
export function barHeights(weeks: ChartWeek[], maxHeight: number, minHeight: number): number[] {
  const peak = Math.max(0, ...weeks.map((w) => w.minutes));
  return weeks.map((w) => {
    if (!(w.minutes > 0) || !(peak > 0)) return 0;
    return Math.max(minHeight, Math.round((w.minutes / peak) * maxHeight));
  });
}
