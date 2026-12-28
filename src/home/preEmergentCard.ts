import { formatMowDay } from '../mow/format';
import type { NotificationPermission } from '../reminder/seasonRow';
import { openRowEndsAt, preEmergentWindow } from '../reminder/window';

/**
 * Home's Pre-emergent card (bold-home.md, D-131). It replaces the season
 * row's `set`, `ask` and `open` states: from Dec 1 (for next year's window)
 * until the open row's end (`openRowEndsAt`), while no pre-emergent has
 * opened that season. Zones 11 and up show nothing. A calendar estimate:
 * never soil temperature. Pure, local time.
 */

const DECEMBER = 11;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export interface PreEmergentCardInput {
  now: number;
  zone: string | undefined;
  /** Whether this calendar year's season opener exists (seasonOpener). */
  hasOpener: boolean;
  permission: NotificationPermission | null;
  askedYear: number | null;
}

export type PreEmergentPhase = 'before' | 'open' | 'closed';

export interface PreEmergentCardModel {
  phase: PreEmergentPhase;
  zone: string;
  /** Before: `65` and `days` (`1 day`). Null once the window opened. */
  days: { value: string; unit: string } | null;
  /** Open: `Open now`; closed: `Closed`. Null before. */
  word: string | null;
  /** The right column's second line: `Opens Mar 1`, `Closes Mar 25`, `Closed Mar 25`. */
  dateLine: string;
  /** The track, as fractions of Dec 1 to the close date. */
  track: { today: number; opens: number };
  trackStart: string;
  trackEnd: string;
  reminder: 'ask' | 'set' | 'none';
  /** The card opens the Mow tab once the window has opened. */
  opensMow: boolean;
}

function startOfDay(ms: number): number {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/** Whole calendar days from `from` to `to` (DST-safe). */
function daysBetween(from: number, to: number): number {
  return Math.round((startOfDay(to) - startOfDay(from)) / 86_400_000);
}

/** `Mar 1 - 25`, or `Feb 22 - Mar 18` across months. */
export function windowSpan(opensAt: number, closesAt: number): string {
  const o = new Date(opensAt);
  const c = new Date(closesAt);
  return o.getMonth() === c.getMonth()
    ? `${MONTHS[o.getMonth()]} ${o.getDate()} - ${c.getDate()}`
    : `${formatMowDay(opensAt)} - ${formatMowDay(closesAt)}`;
}

const clamp = (n: number) => Math.min(1, Math.max(0, n));

export function preEmergentCardModel(input: PreEmergentCardInput): PreEmergentCardModel | null {
  const { now, zone, hasOpener, permission, askedYear } = input;
  if (!zone) return null;
  const d = new Date(now);
  const inDecember = d.getMonth() === DECEMBER;
  // December looks ahead to next year's window; this year's opener cannot count for it.
  const season = inDecember ? d.getFullYear() + 1 : d.getFullYear();
  const window = preEmergentWindow(zone, season);
  if (window === null) return null; // zone 11 and up, or not a zone
  if (!inDecember && hasOpener) return null;
  if (now >= openRowEndsAt(window)) return null;

  const trackFrom = new Date(season - 1, DECEMBER, 1).getTime();
  const span = window.closesAt - trackFrom;
  const phase: PreEmergentPhase =
    now < window.opensAt ? 'before' : now <= window.closesAt ? 'open' : 'closed';
  const days = daysBetween(now, window.opensAt);

  let reminder: PreEmergentCardModel['reminder'] = 'none';
  if (permission === 'granted') reminder = 'set';
  else if (
    // As the old row: never in December (chooseSeasonRow does not ask then),
    // so a December answer cannot spend next year's one ask.
    !inDecember &&
    permission === 'undetermined' &&
    phase === 'before' &&
    askedYear !== d.getFullYear()
  ) {
    reminder = 'ask';
  }

  return {
    phase,
    zone,
    days:
      phase === 'before'
        ? { value: String(Math.max(days, 0)), unit: days === 1 ? 'day' : 'days' }
        : null,
    word: phase === 'open' ? 'Open now' : phase === 'closed' ? 'Closed' : null,
    dateLine:
      phase === 'before'
        ? `Opens ${formatMowDay(window.opensAt)}`
        : phase === 'open'
          ? `Closes ${formatMowDay(window.closesAt)}`
          : `Closed ${formatMowDay(window.closesAt)}`,
    track: {
      today: clamp((now - trackFrom) / span),
      opens: clamp((window.opensAt - trackFrom) / span),
    },
    trackStart: 'Dec 1',
    trackEnd: windowSpan(window.opensAt, window.closesAt),
    reminder: phase === 'before' ? reminder : 'none',
    opensMow: phase !== 'before',
  };
}
