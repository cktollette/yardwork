import { coveredAreaSqFt, totalAreaSqFt } from '../lawn/zones';
import { formatCompact, formatMowDay, formatThousands } from '../mow/format';
import { isMowJob } from '../mow/job';
import type { Mow, Zone } from '../mow/models';
import { deriveStats } from './deriveStats';

/**
 * The Season Recap (docs/design/redesign.md, "Season Recap card"; D-103): one
 * share card for a calendar year of mowing, offered in the dormant months.
 * Pure and framework-free: the screens and the card model read it.
 *
 * The season is a calendar year in the phone's local time. The recap on offer
 * is this year from Dec 1 to Dec 31, last year from Jan 1 to the last day of
 * February, and none from Mar 1 to Nov 30. It exists only when that season has
 * at least one mow (a season of leaf cleanups alone has nothing in the hero).
 */
export interface SeasonRecap {
  year: number;
  /** Mows only: a leaf cleanup is not a mow. At least 1. */
  mows: number;
  /** Hours across every session in the season, leaf cleanups included. */
  hours: number;
  /** Area covered by the season's mows; null without a lawn drawn. */
  sqFtMowed: number | null;
  /** Longest run of weeks with a session, counting only in-season sessions. At least 1. */
  longestStreakWeeks: number;
  /** startedAt of the season's first and last MOW (not leaf cleanup). */
  firstMowAt: number;
  lastMowAt: number;
}

/**
 * The year whose recap is on offer at `now` (local time), or null in season
 * (Mar 1 to Nov 30). January and February recap the year before.
 */
export function recapYear(now: number): number | null {
  const d = new Date(now);
  const month = d.getMonth(); // 0 = Jan
  if (month === 11) return d.getFullYear();
  if (month <= 1) return d.getFullYear() - 1;
  return null;
}

export function deriveSeasonRecap(
  sessions: Mow[],
  zones: Pick<Zone, 'id' | 'areaSqFt'>[],
  now: number,
): SeasonRecap | null {
  const year = recapYear(now);
  if (year === null) return null;
  const start = new Date(year, 0, 1).getTime();
  const end = new Date(year + 1, 0, 1).getTime();
  const season = sessions.filter((s) => {
    if (!Number.isFinite(s.startedAt) || !Number.isFinite(s.durationSeconds)) {
      // A malformed stored session would read NaN hours on a card that leaves
      // the app: drop it and say so in dev.
      if (__DEV__) console.warn(`[season-recap] dropped a malformed session: ${String(s?.id)}`);
      return false;
    }
    return s.startedAt >= start && s.startedAt < end;
  });
  const mowStarts = season.filter((s) => isMowJob(s)).map((s) => s.startedAt);
  if (mowStarts.length === 0) return null;

  const totalArea = totalAreaSqFt(zones as Zone[]);
  // Same rules as Statistics: the season's sessions handed to deriveStats.
  const stats = deriveStats(
    season.map((s) => ({ ...s, coveredAreaSqFt: coveredAreaSqFt(s.zoneIds, zones) })),
    // A past season: no current-year opener cut (the recap reads only the longest streak).
    { areaSqFt: totalArea > 0 ? totalArea : null, now, seasonOpenAt: null },
  );

  return {
    year,
    mows: stats.lifetimeMows,
    hours: stats.lifetimeHours,
    sqFtMowed: stats.lifetimeAreaSqFt,
    longestStreakWeeks: stats.longestStreakWeeks,
    firstMowAt: Math.min(...mowStarts),
    lastMowAt: Math.max(...mowStarts),
  };
}

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

/**
 * The time cell: one decimal of hours (`42.5` `hours`), or whole minutes under
 * one hour in total (`48` `minutes`), never `0.8 hours`.
 */
export function recapTime(hours: number): { value: string; label: string } {
  const minutes = Math.round(hours * 60);
  if (minutes < 60) {
    return { value: String(minutes), label: plural(minutes, 'minute', 'minutes') };
  }
  return { value: hours.toFixed(1), label: 'hours' };
}

/** `18 mows - 42.5 hours`: the line on the Statistics card and the Home row. */
export function recapSummary(recap: SeasonRecap): string {
  const time = recapTime(recap.hours);
  return `${recap.mows} ${plural(recap.mows, 'mow', 'mows')} - ${time.value} ${time.label}`;
}

/** Sq ft mowed for the card: full number, compact from 1,000,000 (`1.2M`). */
export function recapArea(sqFt: number): string {
  return Math.round(sqFt) >= 1_000_000 ? formatCompact(sqFt) : formatThousands(sqFt);
}

/** `Mar 14 - Nov 30`, or one day alone for a single mow day. */
export function recapSpan(recap: SeasonRecap): string {
  const first = formatMowDay(recap.firstMowAt);
  const last = formatMowDay(recap.lastMowAt);
  return first === last ? first : `${first} - ${last}`;
}
