/**
 * Pure, framework-free stats derivation for the Basic Stats screen.
 *
 * No UI, no persistence, no I/O: given an array of mows, an optional lawn area,
 * and the current time, it returns the derived stat values. `now` is injected
 * (never read from the clock here) so the 30-day and streak math is fully
 * deterministic and testable.
 *
 * Gating (a gated stat returns null so the UI can show an unlock hint):
 *  - averages (avgDaysBetweenMows, avgMowsPerWeek30d) require >= 3 mows
 *  - area-based stats (lifetimeAreaSqFt, sqFtPerMinute) require a polygon
 *    (a positive areaSqFt). No polygon => null.
 *  - averageHocInches requires >= 3 mows that HAVE a height of cut (a subset
 *    gate, distinct from total mow count). Fewer => null.
 * Lifetime counts and streaks always compute (empty log => 0).
 *
 * Leaf cleanups and pre-emergents (D-096): the log holds sessions, and a
 * session is a mow unless its job says otherwise (isMowJob). Either counts
 * toward the week streak,
 * hours, and distance. It is not a mow, so it is left out of the mow count,
 * the cadence averages, area mowed, pace, average height of cut, and the
 * most-used tool. Every gate above counts mows only.
 */

import type { EquipmentType } from '../equipment/models';
import { isMowJob } from '../mow/job';
import { seasonOpenAt } from '../mow/seasonOpener';
import { rankToolUsage, type ToolUsage } from '../mow/tools';

const MS_PER_DAY = 86_400_000;
const MS_PER_WEEK = MS_PER_DAY * 7;

/** Minimum mows before averages unlock. */
export const MIN_MOWS_FOR_AVERAGES = 3;

/** Minimum mows *with a height of cut* before the average HOC unlocks. */
export const MIN_MOWS_FOR_AVG_HOC = 3;

/**
 * Minimum mows *that recorded a tool* before the most-used tool unlocks. A
 * subset gate like MIN_MOWS_FOR_AVG_HOC: a most-used tool computed from one or
 * two tagged mows is noise, even in a large log.
 */
export const MIN_MOWS_FOR_MOST_USED_TOOL = 3;

/** The only shape deriveStats needs from a mow — Mow satisfies this structurally. */
export interface StatsMow {
  /** The session's id, passed through to the season opener lookup. */
  id?: string;
  /** epoch ms when the mow started */
  startedAt: number;
  /** epoch ms when the mow ended */
  endedAt: number;
  /** whole seconds elapsed */
  durationSeconds: number;
  /** optional height of cut, in inches; absent means "not set" */
  hocInches?: number;
  /**
   * The area (sq ft) this mow covered, per its zone selection — the caller
   * resolves it via coveredAreaSqFt(mow.zoneIds, zones) before calling. Absent
   * falls back to the whole-lawn `areaSqFt` (so a mow that didn't select zones,
   * or a caller that doesn't resolve coverage, behaves exactly as before).
   */
  coveredAreaSqFt?: number;
  /** Job types recorded on this mow (D-037 enum values); absent means none. */
  toolTypes?: EquipmentType[];
  /**
   * Captured activity for this mow; absent means none was captured. Only the
   * distance is read here (Mow.activity satisfies this structurally).
   */
  activity?: { distanceMi?: number };
  /**
   * What the session was; only `'leaf_cleanup'` and `'pre_emergent'` are not mows (absent or
   * anything else reads as a mow, see sessionJob). Typed loosely because it is
   * read tolerantly straight off storage.
   */
  job?: unknown;
}

export interface DeriveStatsOptions {
  /** Lawn area in square feet, or null/undefined when no polygon is drawn yet. */
  areaSqFt?: number | null;
  /** Current time (epoch ms), injected for deterministic 30-day + streak math. */
  now: number;
  /**
   * Where this season's streak starts: the current year's season opener (the
   * first pre-emergent of the year, docs/design/pre-emergent.md section 2).
   * The current streak counts only weeks from the opener's week on, so the
   * opener's own week is week 1 whatever ran over winter; the longest streak is
   * untouched. Omitted: derived from `sessions` (seasonOpenAt), so every
   * screen that passes the whole log agrees. `null`: no cut.
   */
  seasonOpenAt?: number | null;
}

export interface Stats {
  /** Mows only: a leaf cleanup is a session, not a mow. */
  lifetimeMows: number;
  /** Hours across every session, leaf cleanups included. */
  lifetimeHours: number;
  /** area covered across mows (not leaf cleanups); null without a polygon */
  lifetimeAreaSqFt: number | null;
  /** mean days between consecutive mows; null below MIN_MOWS_FOR_AVERAGES */
  avgDaysBetweenMows: number | null;
  /** mows in the last 30 days, expressed per week; null below MIN_MOWS_FOR_AVERAGES */
  avgMowsPerWeek30d: number | null;
  /**
   * consecutive ISO weeks with a session (a mow or a leaf cleanup), ending
   * at/adjacent to now (grace week)
   */
  currentStreakWeeks: number;
  /** longest run of consecutive ISO weeks with a session, anywhere in history */
  longestStreakWeeks: number;
  /** area covered per minute across all mows; null without a polygon or time */
  sqFtPerMinute: number | null;
  /**
   * Total walking/running distance (miles, 2-decimal) across mows that captured
   * activity; null when NO mow has activity (a data-availability gate, D-011 —
   * the UI shows an unlock hint, never a raw null).
   */
  lifetimeDistanceMi: number | null;
  /**
   * Mean height of cut (inches, 2-decimal) over mows that have one; null below
   * MIN_MOWS_FOR_AVG_HOC mows-with-a-HOC.
   */
  averageHocInches: number | null;
  /** How many mows have a height of cut: progress toward MIN_MOWS_FOR_AVG_HOC. */
  mowsWithHoc: number;
  /** How many mows recorded a tool: progress toward MIN_MOWS_FOR_MOST_USED_TOOL. */
  mowsWithTool: number;
  /**
   * The job type recorded on the most mows (with its mow count), or null below
   * MIN_MOWS_FOR_MOST_USED_TOOL mows-that-recorded-a-tool. Ties break by
   * canonical EQUIPMENT_TYPES order.
   */
  mostUsedTool: ToolUsage | null;
}

/**
 * Monday-based ISO-week index: an integer that increases by exactly 1 for each
 * consecutive ISO week. Weeks are cut at the user's local Monday 00:00 (D-109):
 * the local calendar date is read, then counted on a fixed UTC grid, so
 * "consecutive week" checks are plain integer adjacency, cross year boundaries
 * correctly, and a DST change never moves a session to another week.
 */
export function isoWeekIndex(epochMs: number): number {
  const d = new Date(epochMs);
  // getDay: 0=Sun..6=Sat. Convert to ISO weekday: Mon=0 .. Sun=6.
  const isoDow = (d.getDay() + 6) % 7;
  const calendarDay = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  const mondayMs = calendarDay - isoDow * MS_PER_DAY;
  return Math.floor(mondayMs / MS_PER_WEEK);
}

/**
 * Whether any session (a mow or a leaf cleanup) started in the ISO week that
 * contains `now`. This is the SAME week rule the streak uses (isoWeekIndex:
 * Monday-based, local), exported so screens never re-derive weeks themselves.
 * Drives the binary streak ring.
 */
export function hasMowInCurrentWeek(mows: Pick<StatsMow, 'startedAt'>[], now: number): boolean {
  const currentWeek = isoWeekIndex(now);
  return mows.some((m) => isoWeekIndex(m.startedAt) === currentWeek);
}

/** Dec, Jan, Feb, Mar (0-based months): the dormant season, D-110. */
const DORMANT_MONTHS = new Set([11, 0, 1, 2]);

/** Week `index`'s Monday as a local calendar date (the inverse of isoWeekIndex). */
function weekMonday(index: number): Date {
  // isoWeekIndex counts calendar Mondays on a UTC grid; 1970-01-05 was the
  // first Monday, 4 days past the epoch.
  const calendar = new Date(index * MS_PER_WEEK + 4 * MS_PER_DAY);
  return new Date(calendar.getUTCFullYear(), calendar.getUTCMonth(), calendar.getUTCDate());
}

/**
 * The dormant season (D-110): weeks whose Thursday falls in December through
 * March, local (the ISO rule for which month a week belongs to). An empty
 * dormant week neither counts nor breaks a streak, so a streak alive at the end
 * of November waits out the winter until the first April week (the grace
 * week); a session in a dormant week (a leaf cleanup, a pre-emergent, an early
 * mow) still counts it.
 */
export function isDormantWeek(index: number): boolean {
  const monday = weekMonday(index);
  const thursday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 3);
  return DORMANT_MONTHS.has(thursday.getMonth());
}

/** Whether every week strictly between `from` and `to` is dormant (and so skippable). */
function onlyDormantBetween(from: number, to: number): boolean {
  for (let w = from + 1; w < to; w++) if (!isDormantWeek(w)) return false;
  return true;
}

/** Whether the week containing `now` is dormant (Home's pill reads this). */
export function isDormantNow(now: number): boolean {
  return isDormantWeek(isoWeekIndex(now));
}

function computeStreaks(
  weekIndices: number[],
  currentWeek: number,
  floorWeek: number | null = null,
): { current: number; longest: number } {
  if (weekIndices.length === 0) return { current: 0, longest: 0 };

  const weeks = new Set(weekIndices);
  const sorted = [...weeks].sort((a, b) => a - b);

  // Longest run anywhere in history: consecutive weeks, where empty dormant
  // weeks between two logged weeks are stepped over (they add nothing).
  let longest = 1;
  let run = 1;
  for (let i = 1; i < sorted.length; i++) {
    run = onlyDormantBetween(sorted[i - 1], sorted[i]) ? run + 1 : 1;
    if (run > longest) longest = run;
  }

  // Current streak with the grace-week rule: an empty *current* week does not
  // break the streak, but a fully-elapsed empty week does, unless it is
  // dormant. A mow in the current week counts immediately.
  let current = 0;
  const pastOrPresent = sorted.filter((w) => w <= currentWeek);
  if (pastOrPresent.length > 0) {
    const anchor = pastOrPresent[pastOrPresent.length - 1];
    if (anchor === currentWeek || onlyDormantBetween(anchor, currentWeek)) {
      let w = anchor;
      // The season cut: nothing before the opener's week counts.
      while (floorWeek === null || w >= floorWeek) {
        if (weeks.has(w)) current++;
        else if (!isDormantWeek(w)) break;
        w--;
        // Stop once nothing logged is left below: dormant weeks alone are no run.
        if (w < sorted[0]) break;
      }
    }
  }

  return { current, longest };
}

export function deriveStats(sessions: StatsMow[], opts: DeriveStatsOptions): Stats {
  const { now } = opts;
  const area = opts.areaSqFt != null && opts.areaSqFt > 0 ? opts.areaSqFt : null;

  // `sessions` is the whole log; `mows` is the log without other jobs.
  // Hours, distance, and streaks read `sessions`. Everything else is a
  // statement about mowing and reads `mows` (D-096).
  const mows = sessions.filter((s) => isMowJob(s));

  const lifetimeMows = mows.length;
  const secondsOf = (list: StatsMow[]) =>
    list.reduce((sum, m) => sum + Math.max(0, m.durationSeconds), 0);
  const lifetimeHours = secondsOf(sessions) / 3600;
  // Pace divides area MOWED by time spent MOWING.
  const totalMinutes = secondsOf(mows) / 60;

  // Area-based stats are gated on a polygon (positive lawn area). Each mow
  // contributes the area IT covered (per its zone selection); a mow with no
  // resolved coverage falls back to the whole lawn, so a log of whole-lawn mows
  // reduces to the old `area × count`. Partial mows no longer skew the totals.
  const totalCoveredAreaSqFt =
    area !== null ? mows.reduce((sum, m) => sum + (m.coveredAreaSqFt ?? area), 0) : null;
  const lifetimeAreaSqFt = totalCoveredAreaSqFt;
  const sqFtPerMinute =
    totalCoveredAreaSqFt !== null && lifetimeMows > 0 && totalMinutes > 0
      ? totalCoveredAreaSqFt / totalMinutes
      : null;

  // Averages are gated on a minimum history.
  let avgDaysBetweenMows: number | null = null;
  let avgMowsPerWeek30d: number | null = null;
  if (lifetimeMows >= MIN_MOWS_FOR_AVERAGES) {
    const starts = mows.map((m) => m.startedAt).sort((a, b) => a - b);
    const spanDays = (starts[starts.length - 1] - starts[0]) / MS_PER_DAY;
    avgDaysBetweenMows = spanDays / (starts.length - 1);

    const windowStart = now - 30 * MS_PER_DAY;
    const inWindow = mows.filter((m) => m.startedAt > windowStart && m.startedAt <= now).length;
    avgMowsPerWeek30d = (inWindow * 7) / 30;
  }

  // Average HOC is gated on a minimum of mows that actually have a HOC — a
  // different subset from lifetimeMows, so a log full of HOC-less mows keeps it
  // locked. Rounded to 2 decimals to kill float noise.
  const hocs = mows
    .map((m) => m.hocInches)
    .filter((h): h is number => typeof h === 'number' && Number.isFinite(h));
  const averageHocInches =
    hocs.length >= MIN_MOWS_FOR_AVG_HOC
      ? Math.round((hocs.reduce((sum, h) => sum + h, 0) / hocs.length) * 100) / 100
      : null;

  // Most-used tool, gated on a minimum of mows that actually recorded a tool
  // (subset gate, like averageHocInches). rankToolUsage already applies the
  // canonical tie-break; the top entry is the tool.
  const taggedMows = mows.filter((m) => m.toolTypes && m.toolTypes.length > 0).length;
  const toolRanking = taggedMows >= MIN_MOWS_FOR_MOST_USED_TOOL ? rankToolUsage(mows) : [];
  const mostUsedTool = toolRanking[0] ?? null;

  // Lifetime distance, gated on activity existing: sum distanceMi across
  // sessions (leaf cleanups included) that captured activity; null when NONE did (so the UI shows an unlock hint).
  const distances = sessions
    .map((m) => m.activity?.distanceMi)
    .filter((d): d is number => typeof d === 'number' && Number.isFinite(d));
  const lifetimeDistanceMi =
    distances.length > 0 ? Math.round(distances.reduce((sum, d) => sum + d, 0) * 100) / 100 : null;

  // Streaks count every session: a leaf cleanup keeps the week alive. The
  // current streak starts no earlier than the season opener's week.
  const openAt =
    opts.seasonOpenAt === undefined
      ? seasonOpenAt(sessions, now)
      : opts.seasonOpenAt;
  const { current, longest } = computeStreaks(
    sessions.map((m) => isoWeekIndex(m.startedAt)),
    isoWeekIndex(now),
    openAt === null ? null : isoWeekIndex(openAt),
  );

  return {
    lifetimeMows,
    lifetimeHours,
    lifetimeAreaSqFt,
    avgDaysBetweenMows,
    avgMowsPerWeek30d,
    currentStreakWeeks: current,
    longestStreakWeeks: longest,
    sqFtPerMinute,
    lifetimeDistanceMi,
    averageHocInches,
    mowsWithHoc: hocs.length,
    mowsWithTool: taggedMows,
    mostUsedTool,
  };
}
