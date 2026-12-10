import { formatMowDay } from '../mow/format';
import { openRowEndsAt, preEmergentWindow } from './window';

/**
 * Home's season row (docs/design/pre-emergent.md, section 3, "Asking for
 * permission"): at most one thing, chosen top-down. Pure, local time.
 */

export type NotificationPermission = 'granted' | 'denied' | 'undetermined';

export interface SeasonRowInput {
  now: number;
  /** The saved hardiness zone, e.g. `8a`; absent when not disclosed. */
  zone: string | undefined;
  /** Whether this year's season opener exists (a pre-emergent is down). */
  hasOpener: boolean;
  permission: NotificationPermission;
  /** The year the user last answered the reminder prompt, or null. */
  askedYear: number | null;
  /** Whether a Season Recap exists right now (D-103, Dec 1 to end of Feb). */
  hasRecap: boolean;
  /** A mow is running: the banner owns the bottom, no row. */
  mowInProgress: boolean;
}

export type SeasonRow =
  | { kind: 'ask'; title: string; subtitle: string }
  | { kind: 'set'; title: string; subtitle: string }
  | { kind: 'noZone'; title: string; subtitle: string }
  | { kind: 'open'; title: string; subtitle: string }
  | { kind: 'recap' };

/**
 * With no zone saved, the "set your zone" row shows from Jan 1 to the end of
 * February: there is no open date to stop at, and by March most of the South
 * is already in its window.
 */
const NO_ZONE_ROW_END_MONTH = 2; // March (0-based): the row ends at Mar 1

export function chooseSeasonRow(input: SeasonRowInput): SeasonRow | null {
  const { now, zone, hasOpener, permission, askedYear, hasRecap, mowInProgress } = input;
  if (mowInProgress) return null;
  const year = new Date(now).getFullYear();
  const window = zone === undefined ? null : preEmergentWindow(zone, year);

  if (zone !== undefined && window !== null && !hasOpener) {
    if (now < window.opensAt) {
      if (permission === 'granted') {
        return {
          kind: 'set',
          title: 'Pre-emergent reminder set',
          subtitle: `${formatMowDay(window.opensAt)} - Zone ${zone}`,
        };
      }
      // One ask a year, never on launch. Denied stays quiet: iOS will not
      // prompt again, and the row never links to Settings.
      if (permission === 'undetermined' && askedYear !== year) {
        return {
          kind: 'ask',
          title: 'Pre-emergent reminder',
          subtitle: `Get a heads-up when Zone ${zone}'s window opens`,
        };
      }
    } else if (now < openRowEndsAt(window)) {
      return {
        kind: 'open',
        title: 'Pre-emergent window is open',
        subtitle: `Zone ${zone} - ${formatMowDay(window.opensAt)} to ${formatMowDay(window.closesAt)}`,
      };
    }
  }

  if (
    zone === undefined &&
    permission !== 'denied' &&
    now < new Date(year, NO_ZONE_ROW_END_MONTH, 1).getTime()
  ) {
    return {
      kind: 'noZone',
      title: 'Pre-emergent reminder',
      subtitle: 'Set your hardiness zone to get one',
    };
  }

  return hasRecap ? { kind: 'recap' } : null;
}
