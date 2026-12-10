import type { StatCell } from '../components/StatRow';
import { coveredAreaSqFt } from '../lawn/zones';
import { bestPaceYetSqFtPerMinute } from '../share/shareCardModel';
import { deriveStats, hasMowInCurrentWeek } from '../stats/deriveStats';
import { bagsFilled } from './bags';
import { formatDuration, formatMowDay } from './format';
import { isSeasonOpener } from './seasonOpener';
import { isLeafCleanup, isMowJob, jobNoun, jobTitle, sessionJob } from './job';
import type { Mow, Zone } from './models';

/**
 * Pure view-model for the Mow saved screen. No UI, no I/O: given the saved mow,
 * the full mow history (which includes it), the lawn's zones, and the current
 * time, it returns everything the screen shows. `now` is injected so the streak
 * math is deterministic.
 */
export interface MowSavedModel {
  /** "Mow saved", "Leaf cleanup saved", or "Pre-emergent saved". */
  title: string;
  /** The share button: "Share mow", "Share leaf cleanup", or "Share pre-emergent". */
  shareLabel: string;
  /** The CURRENT week streak after this save. */
  streak: number;
  /** Binary ring, by the same rule Home uses: full when the current week has a mow. */
  ringFull: boolean;
  /** The one line of copy under the title. */
  line: string;
  /** The eyebrow under the ring: `WEEK STREAK`, or `SEASON WEEK` on the season opener. */
  ringLabel: string;
  /**
   * e.g. "Best pace yet - 147 sq ft/min" (thousands separated, like the sq ft
   * cell), or null when this is not a new best.
   */
  bestPaceLabel: string | null;
  /**
   * 1 to 3 cells: time always; then bags for a leaf cleanup with bags logged,
   * else sq ft; then miles. A cell appears only when its data exists.
   */
  cells: StatCell[];
}

/**
 * The line under the title for a given current streak. Shared by both jobs: a
 * leaf cleanup counts toward the streak like a mow.
 */
export function mowSavedLine(streak: number, notMow = false): string {
  // An old-dated session (e.g. a recovered one) can leave the current streak
  // at 0. A leaf cleanup or a pre-emergent this week would start one too, so
  // its line does not say "mow".
  if (streak <= 0) {
    return notMow
      ? 'Logged. Log a session this week to start a streak.'
      : 'Logged. Mow this week to start a streak.';
  }
  if (streak === 1) return 'Your streak starts now.';
  return `${streak} weeks in a row. Your lawn is on a run.`;
}

export function buildMowSavedModel(
  mow: Mow,
  allMows: Mow[],
  zones: Zone[],
  now: number,
): MowSavedModel {
  const streak = deriveStats(allMows, { now }).currentStreakWeeks;
  const leaf = isLeafCleanup(mow);
  const job = sessionJob(mow);

  const cells: StatCell[] = [{ value: formatDuration(mow.durationSeconds), label: 'time' }];
  // The middle cell is activity-aware (D-100), the same rule as the Log card:
  // a leaf cleanup with bags logged shows the bags; otherwise the area THIS
  // session covered, omitted with no lawn drawn (or when every zone it covered
  // has since been deleted).
  const bags = leaf ? bagsFilled(mow.clippingBags) : null;
  const area = coveredAreaSqFt(mow.zoneIds, zones);
  if (bags !== null) {
    cells.push({ value: String(bags), label: bags === 1 ? 'bag' : 'bags' });
  } else if (area > 0) {
    cells.push({ value: Math.round(area).toLocaleString('en-US'), label: 'sq ft' });
  }
  // Activity is captured in the background after the save, so it is normally
  // absent the first time this screen renders.
  const miles = mow.activity?.distanceMi;
  if (typeof miles === 'number' && Number.isFinite(miles)) {
    cells.push({ value: miles.toFixed(1), label: 'miles' });
  }

  // Null for any session that is not a mow (it has no pace).
  const bestPace = bestPaceYetSqFtPerMinute(mow, zones, allMows);

  const standard: MowSavedModel = {
    title: `${jobTitle(job)} saved`,
    shareLabel: `Share ${jobNoun(job)}`,
    streak,
    ringFull: hasMowInCurrentWeek(allMows, now),
    line: mowSavedLine(streak, !isMowJob(mow)),
    ringLabel: 'WEEK STREAK',
    bestPaceLabel:
      bestPace !== null
        ? `Best pace yet - ${Math.round(bestPace).toLocaleString('en-US')} sq ft/min`
        : null,
    cells,
  };

  // The season opener variant (docs/design/pre-emergent.md, section 2): the
  // first pre-emergent of this year opens the season and the streak restarts
  // from its week. Logged on an earlier day (a late log), the ring shows the
  // real streak since then and the line says when the season opened.
  if (!isSeasonOpener(mow, allMows, now)) return standard;
  const year = new Date(mow.startedAt).getFullYear();
  const openedToday = new Date(mow.startedAt).toDateString() === new Date(now).toDateString();
  return {
    ...standard,
    title: `${year} season open`,
    shareLabel: 'Share season open',
    ringLabel: 'SEASON WEEK',
    line: openedToday
      ? 'Your streak starts fresh today.'
      : `Season open since ${formatMowDay(mow.startedAt)}.`,
    bestPaceLabel: null,
  };
}
