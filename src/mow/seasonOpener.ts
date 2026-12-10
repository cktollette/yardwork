import { isPreEmergent, type JobRecord } from './job';

/**
 * The season opener (docs/design/pre-emergent.md, section 2): the earliest
 * pre-emergent, by start, in the calendar year of `now` in local time (the
 * Season Recap's season, D-103). Derived, never stored, so editing or deleting
 * sessions moves it. Only the current year has an opener: a pre-emergent dated
 * in a past year is an ordinary one. Pure, no I/O.
 */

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
    if (new Date(s.startedAt).getFullYear() !== year) continue;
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
