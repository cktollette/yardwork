import type { Activity } from '../activity/ActivityService';
import { formatMowDay, formatThousands } from '../mow/format';
import { formatHoc } from '../mow/hoc';
import type { SessionJob } from '../mow/job';
import { recapArea, recapTime } from '../stats/seasonRecap';

/**
 * What Home's heroes say (bold-home.md, D-131), as plain data so every string
 * is testable without rendering. Pure: no storage, no clock reads.
 */

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** Whole local calendar days from `then` to `now` (0 today, 1 yesterday). */
export function localDaysAgo(then: number, now: number): number {
  const a = new Date(then);
  const b = new Date(now);
  const dayA = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
  const dayB = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.round((dayB - dayA) / 86_400_000);
}

const VERB: Record<SessionJob, string> = {
  mow: 'Mowed',
  leaf_cleanup: 'Leaves cleared',
  pre_emergent: 'Pre-emergent down',
};
const NOUN: Record<SessionJob, string> = {
  mow: 'Last mow',
  leaf_cleanup: 'Last leaf cleanup',
  pre_emergent: 'Last pre-emergent',
};

/**
 * The Session hero's label: `Mowed today`, `Mowed yesterday`, `Mowed Thu`
 * within 6 days, else `Last mow - Dec 6` (and the same for a leaf cleanup or
 * a pre-emergent). A date in the future (a clock change) reads as a date.
 */
export function sessionHeroLabel(job: SessionJob, startedAt: number, now: number): string {
  const ago = localDaysAgo(startedAt, now);
  if (ago === 0) return `${VERB[job]} today`;
  if (ago === 1) return `${VERB[job]} yesterday`;
  if (ago >= 2 && ago <= 6) return `${VERB[job]} ${WEEKDAYS[new Date(startedAt).getDay()]}`;
  return `${NOUN[job]} - ${formatMowDay(startedAt)}`;
}

export type HeroStat = { value: string; label: string };

/**
 * The first three stats the session has, in this order: sq ft covered, height
 * of cut, bags, steps. Fewer is fine; none is an empty list (the row drops).
 * Never a dash.
 */
export function sessionHeroStats(session: {
  coveredSqFt: number;
  hocInches?: number;
  clippingBags?: number;
  activity?: Activity;
}): HeroStat[] {
  const out: HeroStat[] = [];
  if (Number.isFinite(session.coveredSqFt) && session.coveredSqFt > 0) {
    out.push({ value: formatThousands(Math.round(session.coveredSqFt)), label: 'sq ft' });
  }
  if (typeof session.hocInches === 'number' && Number.isFinite(session.hocInches)) {
    out.push({ value: formatHoc(session.hocInches), label: 'height' });
  }
  const bags = session.clippingBags;
  if (typeof bags === 'number' && Number.isFinite(bags) && bags >= 0) {
    out.push({ value: String(Math.round(bags)), label: Math.round(bags) === 1 ? 'bag' : 'bags' });
  }
  const steps = session.activity?.steps;
  if (typeof steps === 'number' && Number.isFinite(steps) && steps > 0) {
    out.push({ value: formatThousands(Math.round(steps)), label: 'steps' });
  }
  return out.slice(0, 3);
}

/** The streak states Home already has (one per hero state). */
export type HeroStatus =
  | 'inProgress'
  | 'mowedThisWeek'
  | 'streakAtRisk'
  | 'onHold'
  | 'streakLapsed';

/** The line under the duration, only when the week is not in the good state. */
export function heroStatusLine(status: HeroStatus): string | null {
  switch (status) {
    case 'inProgress':
      return 'Mowing now';
    case 'streakAtRisk':
      return 'Mow to keep your streak';
    case 'onHold':
      return 'Streak on hold for winter';
    case 'streakLapsed':
      return 'Start a new streak';
    default:
      return null;
  }
}

/**
 * The Season hero's stats, from `deriveSeasonRecap`: hours, sq ft (dropped
 * with no lawn), and the longest streak as `week streak`.
 */
export function seasonHeroStats(recap: {
  hours: number;
  sqFtMowed: number | null;
  longestStreakWeeks: number;
}): HeroStat[] {
  const time = recapTime(recap.hours);
  const out: HeroStat[] = [{ value: time.value, label: time.label }];
  if (recap.sqFtMowed !== null && recap.sqFtMowed > 0) {
    out.push({ value: recapArea(recap.sqFtMowed), label: 'sq ft' });
  }
  out.push({ value: String(recap.longestStreakWeeks), label: 'week streak' });
  return out;
}

/** The Last session card's lines: `Last mow`, and `Dec 6 - 2,503 sq ft` or the date alone. */
export function lastSessionLines(
  job: SessionJob,
  startedAt: number,
  coveredSqFt: number,
): { label: string; meta: string } {
  const day = formatMowDay(startedAt);
  return {
    label: NOUN[job],
    meta:
      Number.isFinite(coveredSqFt) && coveredSqFt > 0
        ? `${day} - ${formatThousands(Math.round(coveredSqFt))} sq ft`
        : day,
  };
}
