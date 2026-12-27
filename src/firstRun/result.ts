import { formatMowDay, formatThousands } from '../mow/format';
import type { Zone } from '../mow/models';
import type { NotificationPermission } from '../reminder/seasonRow';
import { parseZone, preEmergentWindow } from '../reminder/window';
import { totalAreaSqFt } from '../lawn/zones';
import type { FirstRunGoal } from './firstRunStore';

/** What the result screen shows (D-129, spec section 4). Pure: no storage, no clock reads. */

export type ResultCard = 'lawn' | 'window';

/** With goal `weeds` the window card leads; otherwise the lawn card. */
export function resultCardOrder(goal: FirstRunGoal | null): ResultCard[] {
  return goal === 'weeds' ? ['window', 'lawn'] : ['lawn', 'window'];
}

export type LawnSummary =
  | { kind: 'none' }
  | { kind: 'traced'; total: string; detail: string };

/** `6,200` and `2 zones - Bermuda`, or none when no zone exists. */
export function lawnSummary(zones: Zone[]): LawnSummary {
  if (zones.length === 0) return { kind: 'none' };
  const count = `${zones.length} ${zones.length === 1 ? 'zone' : 'zones'}`;
  const grass = zones.find((z) => typeof z.grassType === 'string' && z.grassType.length > 0)
    ?.grassType;
  return {
    kind: 'traced',
    total: formatThousands(Math.round(totalAreaSqFt(zones))),
    detail: grass ? `${count} - ${grass}` : count,
  };
}

export type WindowSummary =
  | { kind: 'noZone' }
  | { kind: 'noWindow'; title: string }
  | { kind: 'window'; title: string; detail: string; opensAt: number };

/**
 * The window card: this year's window when its close date has not passed,
 * otherwise next year's. Zone 11 and up has none.
 */
export function windowSummary(zone: string | undefined, now: number): WindowSummary {
  if (!zone || parseZone(zone) === null) return { kind: 'noZone' };
  const year = new Date(now).getFullYear();
  let window = preEmergentWindow(zone, year);
  if (window === null) {
    return { kind: 'noWindow', title: `No pre-emergent window in Zone ${zone}` };
  }
  if (now > window.closesAt) window = preEmergentWindow(zone, year + 1)!;
  return {
    kind: 'window',
    title: `${formatMowDay(window.opensAt)} to ${formatMowDay(window.closesAt)}`,
    detail: `Zone ${zone} - put it down before soil reaches 55F and crabgrass sprouts.`,
    opensAt: window.opensAt,
  };
}

export type ReminderLine = 'ask' | 'set' | 'none';

/** The line under the window: ask once a year while undetermined, `set` once granted. */
export function reminderLine(
  permission: NotificationPermission | null,
  askedYear: number | null,
  now: number,
): ReminderLine {
  if (permission === 'granted') return 'set';
  if (permission === 'undetermined' && askedYear !== new Date(now).getFullYear()) return 'ask';
  return 'none';
}
