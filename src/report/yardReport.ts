import { RAISE_DECK_FACTOR } from '../checklist/checklist';
import {
  addDays,
  daysBetween,
  growthPotentialMap,
  lawnGrassClass,
  localDayKey,
  mowDaysAsOf,
  sumGrowth,
  usualFromMowDays,
  type GrowthZone,
} from '../growth/growth';
import { formatMowDay } from '../mow/format';
import { formatHoc } from '../mow/hoc';
import { isMowJob, type JobRecord } from '../mow/job';
import { weeklyMinutes, type ChartWeek } from '../stats/weeklyChart';
import type { DailyTemperature } from '../weather/DailyTemperatureService';

/**
 * The Monthly Yard Report (docs/design/yard-report.md, D-120): last calendar
 * month's mows read back on the 1st. Pure, no I/O, derived on the fly; only
 * a dismissed flag is stored (dismissedStore).
 */

export const REPORT_MIN_MOWS = 2;
/** The Home card shows from the 1st through the end of this day of the month. */
export const HOME_CARD_LAST_DAY = 10;
/** Section A: within this fraction of the usual either side reads as on pace. */
export const PACE_TOLERANCE = 0.15;
/** Section C: the window, in local days ending at the month's last day. */
export const CLIPPINGS_WINDOW_DAYS = 56;
export const CLIPPINGS_MIN_EACH = 2;
/** Section D: the smallest drop worth naming, in inches. */
export const HOC_DROP_MIN_IN = 0.25;
/** Section D: a new height at or under this share of the old risks a scalp. */
export const SCALP_SHARE = 2 / 3;
/** Section E: bars in the chart. */
export const REPORT_WEEKS = 8;

const EPS = 1e-9;

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export interface ReportSession extends JobRecord {
  id?: string;
  startedAt: number;
  durationSeconds: number;
  hocInches?: number;
  clippingBags?: number;
}

export interface ReportMonth {
  year: number;
  /** 0-based. */
  month: number;
  /** `November`. */
  label: string;
  /** `2026-11`, the dismissed key. */
  key: string;
  /** Local midnight that starts the month. */
  start: number;
  /** The last moment of the month (local), inclusive. */
  end: number;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** The calendar month (local) holding `at`. */
export function monthOf(at: number): ReportMonth {
  const d = new Date(at);
  const year = d.getFullYear();
  const month = d.getMonth();
  const start = new Date(year, month, 1).getTime();
  const end = new Date(year, month + 1, 1).getTime() - 1;
  return {
    year,
    month,
    label: MONTH_NAMES[month],
    key: `${year}-${pad(month + 1)}`,
    start,
    end,
  };
}

/** The report month at `now`: the previous calendar month, local. */
export function reportMonthOf(now: number): ReportMonth {
  return monthOf(monthOf(now).start - 1);
}

/** Whether `now` is inside the Home card's days (the 1st to the 10th). */
export function inHomeCardDays(now: number): boolean {
  return new Date(now).getDate() <= HOME_CARD_LAST_DAY;
}

const finite = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);

/** Mow-job sessions with a usable start, oldest first. */
function mowJobs<T extends ReportSession>(sessions: readonly T[]): T[] {
  return sessions
    .filter((s) => isMowJob(s) && finite(s.startedAt))
    .sort((a, b) => a.startedAt - b.startedAt);
}

/** Mow jobs started inside `month`. */
export function mowsInMonth<T extends ReportSession>(
  sessions: readonly T[],
  month: ReportMonth,
): T[] {
  return mowJobs(sessions).filter((s) => s.startedAt >= month.start && s.startedAt <= month.end);
}

export interface ReportInterval {
  /** The earlier mow's start (possibly last month). */
  fromAt: number;
  /** The later mow's start, inside the report month. */
  toAt: number;
  /** Local calendar days between the two starts. */
  days: number;
  /** Growing days after the earlier mow through the later one, or null. */
  grown: number | null;
  /** The later mow's height of cut, if set. */
  hocInches: number | null;
  clippingBags: number | null;
}

export type PaceLine =
  | { kind: 'onPace' }
  | { kind: 'slower' | 'quicker'; grown: number; usual: number }
  | { kind: 'learning'; done: number; left: number }
  | { kind: 'noGrassType' }
  /** Usual known but no interval this month has weather. */
  | { kind: 'none' };

export interface LongestGap {
  days: number;
  fromAt: number;
  toAt: number;
  grown: number | null;
  /** Set when the gap has growing days and a usual exists. */
  ratio: number | null;
  /** Null without a ratio. */
  overThird: boolean | null;
  hocInches: number | null;
}

export type Clippings =
  | { kind: 'ready'; short: number; long: number }
  | { kind: 'gated'; short: number; long: number }
  | { kind: 'learning'; left: number }
  | { kind: 'noGrassType' };

export type HocSection =
  | { kind: 'drop'; from: number; to: number; at: number; scalp: boolean }
  | { kind: 'steady'; hocInches: number }
  | { kind: 'gated' };

export interface YardReport {
  month: ReportMonth;
  /** Mow jobs in the month, oldest first; at least 2. */
  mowCount: number;
  /** Each month mow paired with the mow before it. */
  intervals: ReportInterval[];
  /** Mean calendar gap of the month's intervals, unrounded. */
  meanGapDays: number;
  /** Days between the two month mows when there are exactly 2, else null. */
  pairGapDays: number | null;
  usual: number | null;
  pace: PaceLine;
  longestGap: LongestGap;
  clippings: Clippings;
  hoc: HocSection;
  weeks: ChartWeek[];
  seasonMows: number;
  seasonHours: number;
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/**
 * The report for the month before `now`, or null when that month has fewer
 * than 2 mows. `days` is the grass growth weather (may be empty: every
 * weather-based line then falls to its gate or none).
 */
export function deriveYardReport(input: {
  sessions: readonly ReportSession[];
  zones: readonly GrowthZone[];
  days: readonly DailyTemperature[];
  now: number;
}): YardReport | null {
  const month = reportMonthOf(input.now);
  const all = mowJobs(input.sessions);
  const inMonth = all.filter((s) => s.startedAt >= month.start && s.startedAt <= month.end);
  if (inMonth.length < REPORT_MIN_MOWS) return null;

  const grassClass = lawnGrassClass(input.zones);
  const gp =
    grassClass === null ? new Map<string, number>() : growthPotentialMap(input.days, grassClass);
  const intervalFor = (i: number): ReportInterval | null => {
    if (i <= 0) return null;
    const earlier = all[i - 1];
    const later = all[i];
    const fromDay = localDayKey(earlier.startedAt);
    const toDay = localDayKey(later.startedAt);
    return {
      fromAt: earlier.startedAt,
      toAt: later.startedAt,
      days: daysBetween(fromDay, toDay),
      // A same-day pair (front and back logged apart) has no growth to measure.
      grown: grassClass === null || fromDay === toDay ? null : sumGrowth(gp, fromDay, toDay),
      hocInches: finite(later.hocInches) ? later.hocInches : null,
      clippingBags:
        finite(later.clippingBags) && later.clippingBags >= 0 ? later.clippingBags : null,
    };
  };

  const firstIndex = all.indexOf(inMonth[0]);
  const intervals: ReportInterval[] = [];
  for (let i = firstIndex; i < firstIndex + inMonth.length; i++) {
    const interval = intervalFor(i);
    if (interval !== null) intervals.push(interval);
  }
  const meanGapDays = intervals.reduce((sum, v) => sum + v.days, 0) / intervals.length;
  const pairGapDays =
    inMonth.length === 2
      ? daysBetween(localDayKey(inMonth[0].startedAt), localDayKey(inMonth[1].startedAt))
      : null;

  // The usual as of the month's end, so a later month's mows do not move it.
  const learned = grassClass === null ? null : usualFromMowDays(mowDaysAsOf(all, month.end), gp);
  const usual = learned?.usual ?? null;

  // A. Pace.
  let pace: PaceLine;
  const grownThisMonth = intervals.map((v) => v.grown).filter((g): g is number => g !== null);
  if (grassClass === null) pace = { kind: 'noGrassType' };
  else if (usual === null) {
    const done = learned?.qualifyingIntervals ?? 0;
    pace = { kind: 'learning', done, left: 3 - done };
  } else if (grownThisMonth.length === 0) pace = { kind: 'none' };
  else {
    const grown = median(grownThisMonth);
    const ratio = grown / usual;
    if (ratio > 1 + PACE_TOLERANCE + EPS) pace = { kind: 'slower', grown, usual };
    else if (ratio < 1 - PACE_TOLERANCE - EPS) pace = { kind: 'quicker', grown, usual };
    else pace = { kind: 'onPace' };
  }

  // B. Longest gap: most growing days, else most calendar days; a tie takes the later.
  const withGrowth = intervals.filter((v) => v.grown !== null);
  const pool = withGrowth.length > 0 ? withGrowth : intervals;
  const key = (v: ReportInterval) => (withGrowth.length > 0 ? (v.grown as number) : v.days);
  const longest = pool.reduce((best, v) => (key(v) >= key(best) ? v : best));
  const ratio = longest.grown !== null && usual !== null ? longest.grown / usual : null;
  const longestGap: LongestGap = {
    days: longest.days,
    fromAt: longest.fromAt,
    toAt: longest.toAt,
    grown: longest.grown,
    ratio,
    overThird: ratio === null ? null : ratio >= RAISE_DECK_FACTOR - EPS,
    hocInches: longest.hocInches,
  };

  // C. Clippings over the 8 weeks ending at the month's last day.
  let clippings: Clippings;
  if (grassClass === null) clippings = { kind: 'noGrassType' };
  else if (usual === null)
    clippings = {
      kind: 'learning',
      left: 3 - (learned?.qualifyingIntervals ?? 0),
    };
  else {
    const lastDay = localDayKey(month.end);
    const firstDay = addDays(lastDay, -(CLIPPINGS_WINDOW_DAYS - 1));
    const short: number[] = [];
    const long: number[] = [];
    all.forEach((s, i) => {
      const day = localDayKey(s.startedAt);
      if (day < firstDay || day > lastDay) return;
      const v = intervalFor(i);
      if (v === null || v.grown === null || v.clippingBags === null) return;
      (v.grown < usual ? short : long).push(v.clippingBags);
    });
    const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
    clippings =
      short.length >= CLIPPINGS_MIN_EACH && long.length >= CLIPPINGS_MIN_EACH
        ? { kind: 'ready', short: mean(short), long: mean(long) }
        : { kind: 'gated', short: short.length, long: long.length };
  }

  // D. Height of cut: the last mow before the month, then the month's mows.
  const before = firstIndex > 0 ? [all[firstIndex - 1]] : [];
  const chain = [...before, ...inMonth];
  const withHoc = chain.filter((s) => finite(s.hocInches));
  let hoc: HocSection;
  if (withHoc.length < 2) hoc = { kind: 'gated' };
  else {
    let drop: { from: number; to: number; at: number } | null = null;
    // Consecutive mows that set a height (a mow without one is skipped over).
    for (let i = 1; i < withHoc.length; i++) {
      const a = withHoc[i - 1].hocInches as number;
      const b = withHoc[i].hocInches as number;
      if (a - b >= HOC_DROP_MIN_IN - EPS && (drop === null || a - b > drop.from - drop.to + EPS)) {
        drop = { from: a, to: b, at: withHoc[i].startedAt };
      }
    }
    if (drop !== null) {
      hoc = {
        kind: 'drop',
        ...drop,
        scalp: drop.to <= drop.from * SCALP_SHARE + EPS,
      };
    } else {
      const counts = new Map<number, { n: number; last: number }>();
      for (const s of inMonth) {
        if (!finite(s.hocInches)) continue;
        const c = counts.get(s.hocInches) ?? { n: 0, last: 0 };
        counts.set(s.hocInches, { n: c.n + 1, last: s.startedAt });
      }
      let best: { h: number; n: number; last: number } | null = null;
      for (const [h, c] of counts) {
        if (best === null || c.n > best.n || (c.n === best.n && c.last > best.last)) {
          best = { h, ...c };
        }
      }
      // Only the mow before the month had a height: steady at that one.
      hoc = {
        kind: 'steady',
        hocInches: best?.h ?? (withHoc[withHoc.length - 1].hocInches as number),
      };
    }
  }

  // E. The 8 weeks ending with the week of the month's last day; season so far.
  const usable = input.sessions.filter((s) => finite(s.startedAt) && finite(s.durationSeconds));
  const weeks = weeklyMinutes(
    usable.filter((s) => s.startedAt <= month.end),
    month.end,
    REPORT_WEEKS,
  );
  const seasonStart = new Date(month.year, 0, 1).getTime();
  const season = usable.filter((s) => s.startedAt >= seasonStart && s.startedAt <= month.end);
  const seasonMows = season.filter((s) => isMowJob(s)).length;
  const seasonHours = season.reduce((sum, s) => sum + Math.max(0, s.durationSeconds), 0) / 3600;

  return {
    month,
    mowCount: inMonth.length,
    intervals,
    meanGapDays,
    pairGapDays,
    usual,
    pace,
    longestGap,
    clippings,
    hoc,
    weeks,
    seasonMows,
    seasonHours,
  };
}

// ---- Copy (ASCII only, " - " separator) ----

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);
const oneDecimal = (n: number) => n.toFixed(1);

/** `every 5 days` / `daily` / `9 days apart` (no leading capital). */
function gapPhrase(report: YardReport): string {
  if (report.pairGapDays !== null) {
    if (report.pairGapDays === 0) return 'on the same day';
    return `${report.pairGapDays} ${plural(report.pairGapDays, 'day', 'days')} apart`;
  }
  if (report.meanGapDays < 1.5) return 'daily';
  return `every ${Math.round(report.meanGapDays)} days`;
}

/** `6 mows - every 5 days`: the card's headline and the Statistics subtitle. */
export function reportHeadline(report: YardReport): string {
  return `${report.mowCount} mows - ${gapPhrase(report)}`;
}

/** Section A's second line: `Every 5 days on average`, `9 days apart`. */
export function reportGapLine(report: YardReport): string {
  if (report.pairGapDays !== null) {
    const phrase = gapPhrase(report);
    return phrase[0].toUpperCase() + phrase.slice(1);
  }
  if (report.meanGapDays < 1.5) return 'Daily on average';
  return `Every ${Math.round(report.meanGapDays)} days on average`;
}

/** Section A's pace line, or null for no line. */
export function paceText(pace: PaceLine): string | null {
  switch (pace.kind) {
    case 'onPace':
      return 'On your usual pace';
    case 'slower':
      return `Slower than your usual - ${oneDecimal(pace.grown)} growing days vs ${oneDecimal(pace.usual)}`;
    case 'quicker':
      return `Quicker than your usual - ${oneDecimal(pace.grown)} growing days vs ${oneDecimal(pace.usual)}`;
    case 'learning':
      return learnPaceHint(pace.left);
    case 'noGrassType':
      return 'Set a grass type to compare with your pace';
    case 'none':
      return null;
  }
}

/** The growth card's own learning copy. */
export function learnPaceHint(left: number): string {
  return `Log ${left} more ${plural(left, 'mow', 'mows')} to learn your pace`;
}

/** `Nov 3 to Nov 14`. */
export function gapSpan(gap: LongestGap): string {
  return `${formatMowDay(gap.fromAt)} to ${formatMowDay(gap.toAt)}`;
}

/** `11 days`. */
export function gapDays(gap: LongestGap): string {
  return `${gap.days} ${plural(gap.days, 'day', 'days')}`;
}

/** Section B's 1/3 rule line, or null. */
export function thirdRuleText(gap: LongestGap): string | null {
  if (gap.grown === null || gap.ratio === null) return null;
  if (gap.overThird) {
    const lead = `${oneDecimal(gap.grown)} growing days - ${oneDecimal(gap.ratio)}x your usual.`;
    return gap.hocInches !== null
      ? `${lead} At ${formatHoc(gap.hocInches)} that likely took off more than a third.`
      : `${lead} That likely took off more than a third.`;
  }
  return `${oneDecimal(gap.grown)} growing days - within your usual pace.`;
}

export const THIRD_RULE_TIP = 'Next time, raise the deck a notch for the first cut back.';
export const SCALP_TIP =
  'Taking a third or more off the height at once can scalp the turf. Step down over two or three mows.';

/** Section C's ready line. */
export function clippingsLine(c: { short: number; long: number }): string {
  const diff = Number((c.long - c.short).toFixed(1));
  return diff > 0
    ? `Long gaps filled ${diff.toFixed(1)} more bags a mow.`
    : 'Gap length did not change your bags.';
}

/** `24 mows - 18.5 hours`. */
export function seasonSoFar(report: YardReport): string {
  return `${report.seasonMows} ${plural(report.seasonMows, 'mow', 'mows')} - ${oneDecimal(report.seasonHours)} hours`;
}

/**
 * The Home card's third line: a broken 1/3 rule first, then a scalp, then the
 * season so far. `weatherReady` false (loading) skips the weather-based line.
 */
export function cardLine(report: YardReport, weatherReady: boolean): string {
  const gap = report.longestGap;
  if (weatherReady && gap.overThird) {
    return `Longest gap: ${gapDays(gap)}, likely more than a third`;
  }
  if (report.hoc.kind === 'drop' && report.hoc.scalp) {
    return `Height dropped ${formatHoc(report.hoc.from)} to ${formatHoc(report.hoc.to)} on ${formatMowDay(report.hoc.at)}`;
  }
  return `Season so far: ${seasonSoFar(report)}`;
}
