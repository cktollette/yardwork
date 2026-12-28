import type { DailyTemperature } from '../weather/DailyTemperatureService';
import { isMowJob, type JobRecord } from '../mow/job';

/**
 * Grass growth: mow timing from temperature (D-115, docs/design/grass-growth.md).
 *
 * Pure: no I/O. Fed the DailyTemperatureService days (local calendar days at the
 * lawn), the lawn's zones, the log, and `now`. Every day here is a local
 * `YYYY-MM-DD` key; mows are placed on the device's local day of `startedAt`,
 * which is the lawn's day for anyone mowing their own lawn.
 */

/** Grass classes the growth potential model knows. */
export type GrassClass = 'warm' | 'cool';

/** Growth potential constants (PACE Turf; Gelernter and Stowell 2005), in C. */
export const GP_CONSTANTS: Record<GrassClass, { optimumC: number; variance: number }> = {
  warm: { optimumC: 31, variance: 7 },
  cool: { optimumC: 20, variance: 5.5 },
};

const GRASS_CLASS: ReadonlyMap<string, GrassClass> = new Map(Object.entries({
  Bermuda: 'warm',
  Zoysia: 'warm',
  'St. Augustine': 'warm',
  Centipede: 'warm',
  Buffalo: 'warm',
  Fescue: 'cool',
  'Kentucky Bluegrass': 'cool',
  Ryegrass: 'cool',
} as Record<string, GrassClass>));

/** Intervals considered for your usual: the newest 5 (from the 6 newest mows). */
export const USUAL_MAX_INTERVALS = 5;
/** Qualifying intervals needed before there is a usual. */
export const USUAL_MIN_INTERVALS = 3;
/** An interval shorter than this is a redo; longer is a vacation or a lost log. */
export const INTERVAL_MIN_DAYS = 2;
export const INTERVAL_MAX_DAYS = 21;
/** An interval with less growth than this was dormant and teaches nothing. */
export const INTERVAL_MIN_GROWING_DAYS = 1.0;
/** Dormant: the last 7 days (today included) sum below this. */
export const DORMANT_WINDOW_DAYS = 7;
export const DORMANT_THRESHOLD = 0.7;
/** The service's limits: how far back days exist, how far ahead the walk goes. */
export const MAX_PAST_DAYS = 92;
export const MAX_FORECAST_DAYS_AHEAD = 15;

/** The minimal mow shape the model reads. */
export interface GrowthMow extends JobRecord {
  startedAt: number;
}

/** The minimal zone shape the model reads. */
export interface GrowthZone {
  areaSqFt: number;
  grassType?: string;
}

export type Due =
  | { kind: 'today' }
  | { kind: 'now'; pastBy: number }
  | { kind: 'on'; date: string }
  | { kind: 'beyond' };

export type GrowthResult =
  /** No zone has a classed grass type (none set, or only Other). */
  | { kind: 'noGrassType' }
  /** No mow in the log yet. */
  | { kind: 'noMows' }
  /** The weather days do not cover the span since the last mow. */
  | { kind: 'noData' }
  | {
      kind: 'ready';
      grassClass: GrassClass;
      /** The last mow's local day. */
      lastMowDay: string;
      /**
       * Set when the last mow is older than the weather there is (more than
       * 92 days back, as in spring before the first mow): the count runs from
       * this day, the oldest one known. Null otherwise.
       */
      countingSince: string | null;
      /** Growth potential summed from the day after the last mow through today. */
      growingDays: number;
      dormant: boolean;
      /** Qualifying intervals found (for the Learning gate's `1 of 3`). */
      qualifyingIntervals: number;
      /** Median growing days between mows, or null while learning. */
      usual: number | null;
      /**
       * Null while learning or dormant, and when the forecast stops short of
       * 15 days without reaching the usual (no honest answer to give).
       */
      due: Due | null;
      /**
       * The count day by day for the curve: 0 on the day it starts from (the
       * last mow, or the day before `countingSince`), then the running total
       * through today. Its last value is `growingDays`.
       */
      series: number[];
      /**
       * The running total on the forecast days walked for `due` (to the due day
       * for `on`, all 15 for `beyond`); empty otherwise.
       */
      forecast: number[];
    };

/** Growth potential for one day, 0 to 1, from its high and low in F. */
export function growthPotential(highF: number, lowF: number, grassClass: GrassClass): number {
  const meanC = ((highF + lowF) / 2 - 32) * (5 / 9);
  const { optimumC, variance } = GP_CONSTANTS[grassClass];
  return Math.exp(-0.5 * ((meanC - optimumC) / variance) ** 2);
}

/**
 * The lawn's class: the class of its largest zone (by area) that has a
 * classed grass type, or null when none does.
 */
export function lawnGrassClass(zones: readonly GrowthZone[]): GrassClass | null {
  let best: { cls: GrassClass; area: number } | null = null;
  for (const zone of zones) {
    // A Map, so a malformed stored value ("toString") is just unclassed.
    const cls = typeof zone.grassType === 'string' ? GRASS_CLASS.get(zone.grassType) : undefined;
    if (!cls) continue;
    const area = Number.isFinite(zone.areaSqFt) ? zone.areaSqFt : 0;
    if (best === null || area > best.area) best = { cls, area };
  }
  return best?.cls ?? null;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** The device-local calendar day of a timestamp, `YYYY-MM-DD`. */
export function localDayKey(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** A day key moved by whole days (calendar arithmetic, no time zone involved). */
export function addDays(day: string, n: number): string {
  const [y, m, d] = day.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}

/** Whole days from `a` to `b` (positive when b is later). */
export function daysBetween(a: string, b: string): number {
  const toUtc = (day: string) => {
    const [y, m, d] = day.split('-').map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((toUtc(b) - toUtc(a)) / 86_400_000);
}

/**
 * Days of weather the model needs before today: from the day after the oldest
 * mow it reads (the 6th newest mow) through today, and never fewer than the
 * dormant window's 6 days before today; capped at the service's 92. Feeds the
 * fetch's `pastDays`.
 */
export function neededPastDays(mows: readonly GrowthMow[], now: number): number {
  const dormantDays = DORMANT_WINDOW_DAYS - 1;
  const days = mowDays(mows);
  if (days.length === 0) return dormantDays;
  const oldest = days[Math.min(days.length, USUAL_MAX_INTERVALS + 1) - 1];
  const sinceOldest = daysBetween(oldest, localDayKey(now)) - 1;
  return Math.min(MAX_PAST_DAYS, Math.max(dormantDays, sinceOldest));
}

/** Local days of mow-job sessions, newest first. */
function mowDays(mows: readonly GrowthMow[]): string[] {
  return mows
    .filter((m) => isMowJob(m) && Number.isFinite(m.startedAt))
    .sort((a, b) => b.startedAt - a.startedAt)
    .map((m) => localDayKey(m.startedAt));
}

/**
 * Sum of growth potential over the days after `fromDay` through `toDay`
 * inclusive, or null when any of those days is missing from the weather.
 */
export function sumGrowth(
  gp: ReadonlyMap<string, number>,
  fromDay: string,
  toDay: string,
): number | null {
  let total = 0;
  for (let day = addDays(fromDay, 1); day <= toDay; day = addDays(day, 1)) {
    const value = gp.get(day);
    if (value === undefined) return null;
    total += value;
  }
  return total;
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/** Growth potential per local day for a grass class. */
export function growthPotentialMap(
  days: readonly DailyTemperature[],
  grassClass: GrassClass,
): Map<string, number> {
  const gp = new Map<string, number>();
  for (const d of days) gp.set(d.date, growthPotential(d.highF, d.lowF, grassClass));
  return gp;
}

/**
 * Your usual: the median growing days of the newest 5 intervals that qualify
 * by gap, coverage, and growth, or null with fewer than 3. `days` are mow days
 * newest first (as `mowDays`).
 */
export function usualFromMowDays(
  days: readonly string[],
  gp: ReadonlyMap<string, number>,
): { usual: number | null; qualifyingIntervals: number } {
  const intervals: number[] = [];
  const pairs = Math.min(days.length - 1, USUAL_MAX_INTERVALS);
  for (let i = 0; i < pairs; i++) {
    const later = days[i];
    const earlier = days[i + 1];
    const gap = daysBetween(earlier, later);
    if (gap < INTERVAL_MIN_DAYS || gap > INTERVAL_MAX_DAYS) continue;
    const grown = sumGrowth(gp, earlier, later);
    if (grown === null || grown < INTERVAL_MIN_GROWING_DAYS) continue;
    intervals.push(grown);
  }
  return {
    usual: intervals.length >= USUAL_MIN_INTERVALS ? median(intervals) : null,
    qualifyingIntervals: intervals.length,
  };
}

/**
 * The running total of growth potential after `fromDay` through `toDay`, one
 * value per day starting with 0 on `fromDay`, or null when a day is missing.
 * Adds in the same order as `sumGrowth`, so the last value equals its total.
 */
export function cumulativeGrowth(
  gp: ReadonlyMap<string, number>,
  fromDay: string,
  toDay: string,
): number[] | null {
  const out = [0];
  let total = 0;
  for (let day = addDays(fromDay, 1); day <= toDay; day = addDays(day, 1)) {
    const value = gp.get(day);
    if (value === undefined) return null;
    total += value;
    out.push(total);
  }
  return out;
}

/** Local days of mow-job sessions started at or before `asOf`, newest first. */
export function mowDaysAsOf(mows: readonly GrowthMow[], asOf: number): string[] {
  return mowDays(mows.filter((m) => m.startedAt <= asOf));
}

/** The whole model: one result for the Home card. */
export function computeGrowth(input: {
  days: readonly DailyTemperature[];
  zones: readonly GrowthZone[];
  mows: readonly GrowthMow[];
  now: number;
}): GrowthResult {
  const grassClass = lawnGrassClass(input.zones);
  if (grassClass === null) return { kind: 'noGrassType' };
  const days = mowDays(input.mows);
  if (days.length === 0) return { kind: 'noMows' };

  const gp = growthPotentialMap(input.days, grassClass);

  const today = localDayKey(input.now);
  const lastMowDay = days[0];
  // A last mow dated after today (a clock change) has had no growth since.
  let countingSince: string | null = null;
  let growingDays = lastMowDay >= today ? 0 : sumGrowth(gp, lastMowDay, today);
  if (growingDays === null) {
    // A last mow older than the oldest weather day: count from that day, if
    // every day from it through today is there.
    const firstDay = input.days.reduce<string | null>(
      (min, d) => (min === null || d.date < min ? d.date : min),
      null,
    );
    if (firstDay !== null && addDays(lastMowDay, 1) < firstDay && firstDay <= today) {
      growingDays = sumGrowth(gp, addDays(firstDay, -1), today);
      countingSince = firstDay;
    }
  }
  if (growingDays === null) return { kind: 'noData' };
  const seriesFrom = countingSince !== null ? addDays(countingSince, -1) : lastMowDay;
  const series =
    lastMowDay >= today && countingSince === null
      ? [0]
      : (cumulativeGrowth(gp, seriesFrom, today) ?? [growingDays]);
  const forecast: number[] = [];

  // Dormant: the last 7 days, today included, all known and summing under 0.7.
  const dormantSum = sumGrowth(gp, addDays(today, -DORMANT_WINDOW_DAYS), today);
  const dormant = dormantSum !== null && dormantSum < DORMANT_THRESHOLD;

  // Your usual: the newest 5 intervals that qualify by gap, coverage, and growth.
  const { usual, qualifyingIntervals } = usualFromMowDays(days, gp);

  let due: Due | null = null;
  if (usual !== null && !dormant) {
    if (growingDays >= usual) {
      const grown: number = growingDays;
      const beforeToday = grown - (lastMowDay >= today ? 0 : (gp.get(today) ?? 0));
      due = beforeToday < usual ? { kind: 'today' } : { kind: 'now', pastBy: grown - usual };
    } else {
      // Beyond only when all 15 forecast days were walked; a short forecast
      // that never reaches the usual leaves no due line rather than a guess.
      let total = growingDays;
      for (let n = 1; n <= MAX_FORECAST_DAYS_AHEAD; n++) {
        const day = addDays(today, n);
        const value = gp.get(day);
        if (value === undefined) break;
        total += value;
        forecast.push(total);
        if (total >= usual) {
          due = { kind: 'on', date: day };
          break;
        }
        if (n === MAX_FORECAST_DAYS_AHEAD) due = { kind: 'beyond' };
      }
      // A walk that ran out of forecast leaves no due line, and no forecast curve.
      if (due === null) forecast.length = 0;
    }
  }

  return {
    kind: 'ready',
    grassClass,
    lastMowDay,
    countingSince,
    growingDays,
    dormant,
    qualifyingIntervals,
    usual,
    due,
    series,
    forecast,
  };
}
