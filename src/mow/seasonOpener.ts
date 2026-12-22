import { isPreEmergent, type JobRecord } from './job';

/**
 * The season opener (docs/design/pre-emergent.md, section 2): the earliest
 * pre-emergent, by start, in the calendar year of `now` in local time (the
 * Season Recap's season, D-103). Derived, never stored, so editing or deleting
 * sessions moves it. Only the current year has an opener: a pre-emergent dated
 * in a past year is an ordinary one. Only a pre-emergent dated January to June
 * can open the season (D-119, Kent 2026-12-22): a fall application (a September
 * Poa annua pass) is an ordinary pre-emergent, so it never resets a summer
 * streak or calls September a season opening. Pure, no I/O.
 */

/** The last month (0-based, local) whose pre-emergent can open the season: June. */
export const LAST_OPENER_MONTH = 5;

type OpenerSession = JobRecord & { id?: string; startedAt: number };

const isFiniteNumber = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);

/** The current year's opener, or null before the first pre-emergent of the year. */
export function seasonOpener<T extends OpenerSession>(sessions: T[], now: number): T | null {
  const year = new Date(now).getFullYear();
  let best: T | null = null;
  for (const s of sessions) {
    if (!isPreEmergent(s) || !isFiniteNumber(s.startedAt)) continue;
    // A session dated after `now` cannot have opened the season yet.
    if (s.startedAt > now) continue;
    const started = new Date(s.startedAt);
    if (started.getFullYear() !== year) continue;
    if (started.getMonth() > LAST_OPENER_MONTH) continue;
    // Earliest start wins; an exact tie goes to the lower id, so the choice
    // never depends on the order the log was read in.
    if (
      best === null ||
      s.startedAt < best.startedAt ||
      (s.startedAt === best.startedAt && (s.id ?? '') < (best.id ?? ''))
    ) {
      best = s;
    }
  }
  return best;
}

/** The opener's start, or null: the streak's season cut (deriveStats). */
export function seasonOpenAt(sessions: OpenerSession[], now: number): number | null {
  return seasonOpener(sessions, now)?.startedAt ?? null;
}

/** Whether `session` is the current year's opener. */
export function isSeasonOpener(
  session: { id: string },
  sessions: OpenerSession[],
  now: number,
): boolean {
  const opener = seasonOpener(sessions, now);
  return opener !== null && opener.id === session.id;
}

/** `2027 season opener`, the Mow detail row. */
export function seasonOpenerLabel(startedAt: number): string {
  return `${new Date(startedAt).getFullYear()} season opener`;
}
