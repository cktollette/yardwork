import type { JobRecord } from '../mow/job';
import { sessionJob } from '../mow/job';
import { recapTime } from '../stats/seasonRecap';

/**
 * The Season card on Home (bold-home.md, D-131): Mar 1 to Nov 30, once the
 * year has a mow. One bar per mow of the year, oldest first, the latest 24 at
 * most. Mows only (no leaf cleanups or pre-emergents). Pure.
 */

export const SEASON_CARD_MAX_BARS = 24;
/** A short mow still gets a visible bar. */
export const SEASON_BAR_MIN_FRACTION = 0.2;

export interface SeasonCardModel {
  title: string;
  count: string;
  unit: string;
  hours: { value: string; label: string };
  /** Each bar's height as a fraction of the tallest, oldest first; the last is the latest. */
  bars: number[];
  /** `Last 24 mows` when older mows were left out. */
  trimmedLabel: string | null;
}

type Session = JobRecord & { startedAt: number; durationSeconds: number };

export function seasonCardModel(sessions: Session[], now: number): SeasonCardModel | null {
  const d = new Date(now);
  const month = d.getMonth();
  if (month < 2 || month > 10) return null; // Mar 1 to Nov 30
  const year = d.getFullYear();
  const start = new Date(year, 0, 1).getTime();
  const mows = sessions
    .filter((s) => sessionJob(s) === 'mow' && s.startedAt >= start && s.startedAt <= now)
    .sort((a, b) => a.startedAt - b.startedAt);
  if (mows.length === 0) return null;
  const shown = mows.slice(-SEASON_CARD_MAX_BARS);
  const longest = Math.max(...shown.map((m) => m.durationSeconds), 1);
  const totalSeconds = mows.reduce((sum, m) => sum + Math.max(0, m.durationSeconds), 0);
  return {
    title: `${year} season`,
    count: String(mows.length),
    unit: mows.length === 1 ? 'mow' : 'mows',
    hours: recapTime(totalSeconds / 3600),
    bars: shown.map((m) => Math.max(SEASON_BAR_MIN_FRACTION, Math.max(0, m.durationSeconds) / longest)),
    trimmedLabel: mows.length > SEASON_CARD_MAX_BARS ? `Last ${SEASON_CARD_MAX_BARS} mows` : null,
  };
}
