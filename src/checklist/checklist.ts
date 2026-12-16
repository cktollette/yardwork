import type { DailyTemperature } from '../weather/DailyTemperatureService';
import {
  addDays,
  computeGrowth,
  lawnGrassClass,
  localDayKey,
  type GrowthZone,
} from '../growth/growth';
import { formatDayKey } from '../growth/growthCardModel';
import { isMowJob, type JobRecord } from '../mow/job';
import { HOC_MAX, clampHoc, formatHoc } from '../mow/hoc';

/**
 * Smart checklists (D-117, docs/design/smart-checklists.md): up to three short
 * items on the Before you mow card, picked by rules from data already on the
 * phone. Pure: no I/O. The screen loads the log, the lawn, the Garage, and the
 * grass growth cache, and calls `computeChecklist` once when the card first
 * shows for a mow.
 */

/** Rule ids, in priority order. Stored on the mow (`checks`) when checked. */
export const CHECKLIST_IDS = [
  'raise_deck',
  'heat_hoc',
  'wet_grass',
  'sharpen_blade',
  'change_oil',
] as const;
export type ChecklistId = (typeof CHECKLIST_IDS)[number];

export function isChecklistId(value: unknown): value is ChecklistId {
  return typeof value === 'string' && (CHECKLIST_IDS as readonly string[]).includes(value);
}

/** Rule 1: growing days since the last mow at least this many times the usual. */
export const RAISE_DECK_FACTOR = 1.5;
/** Rule 1 raises the height of cut by this much (at most HOC_MAX). */
export const RAISE_DECK_STEP_IN = 0.5;
/** Rule 2: today's forecast high at or above this, in F. */
export const HEAT_HIGH_F = 90;
/** Rule 2: a cool-season lawn cut below this is told to mow at it, in inches. */
export const HEAT_HOC_IN = 3.5;
/** Rule 3: rain yesterday plus today at or above this, in inches. */
export const WET_RAIN_IN = 0.25;
/** Rule 4: sharpen about every 20 to 25 hours of mowing. */
export const SHARPEN_BLADE_HOURS = 20;
/** Rule 5: change a gas mower's oil about every 50 hours. */
export const CHANGE_OIL_HOURS = 50;
/** Items shown at most, and on a phone shorter than 700 pt. */
export const CHECKLIST_MAX = 3;
export const CHECKLIST_MAX_SMALL = 2;

/** One shown item: its rule, its copy, and for rules 1 and 2 the height it sets. */
export interface ChecklistItem {
  id: ChecklistId;
  title: string;
  reason: string;
  /** The height of cut checking this item sets (rules 1 and 2, when one is set). */
  hocTo?: number;
}

/** The minimal mow shape the rules read. */
export interface ChecklistMow extends JobRecord {
  startedAt: number;
  durationSeconds: number;
  checks?: unknown;
}

/** The minimal Garage shape the rules read. */
export interface ChecklistEquipment {
  type: string;
  powerSource: string;
}

/** Past-tense labels for Mow detail's `Done` row, one per id. */
export const CHECK_DONE_LABELS: Record<ChecklistId, string> = {
  raise_deck: 'Raised deck',
  heat_hoc: 'Mowed tall for heat',
  wet_grass: 'Wet clippings',
  sharpen_blade: 'Sharpened blade',
  change_oil: 'Changed oil',
};

function devLog(message: string): void {
  if (__DEV__) console.warn(`[checklist] ${message}`);
}

/**
 * A stored `checks` value read tolerantly: known ids only, deduped, in rule
 * order. Unknown or malformed entries are dropped and dev-logged, never thrown.
 */
export function checksOf(record: { checks?: unknown }): ChecklistId[] {
  const raw = record.checks;
  if (raw === undefined) return [];
  if (!Array.isArray(raw)) {
    devLog('dropped a malformed checks value');
    return [];
  }
  const known = new Set<ChecklistId>();
  let dropped = 0;
  for (const value of raw) {
    if (isChecklistId(value)) known.add(value);
    else dropped += 1;
  }
  if (dropped > 0) devLog(`dropped ${dropped} unknown check id(s)`);
  return CHECKLIST_IDS.filter((id) => known.has(id));
}

/** The largest zone's classed grass type name (for rule 2's reason), or null. */
function lawnGrassTypeName(zones: readonly GrowthZone[]): string | null {
  let best: { name: string; area: number } | null = null;
  for (const zone of zones) {
    if (typeof zone.grassType !== 'string') continue;
    if (lawnGrassClass([zone]) === null) continue;
    const area = Number.isFinite(zone.areaSqFt) ? zone.areaSqFt : 0;
    if (best === null || area > best.area) best = { name: zone.grassType, area };
  }
  return best?.name ?? null;
}

/**
 * Hours of mowing (mow jobs only) since the newest session where `id` was
 * checked, that session included (the work was done before it was mowed), or
 * across the whole log when it was never checked.
 */
export function hoursSinceCheck(
  mows: readonly ChecklistMow[],
  id: ChecklistId,
): { hours: number; everChecked: boolean } {
  let since = -Infinity;
  for (const mow of mows) {
    if (mow.startedAt > since && checksOf(mow).includes(id)) since = mow.startedAt;
  }
  let seconds = 0;
  for (const mow of mows) {
    if (mow.startedAt < since || !isMowJob(mow)) continue;
    if (Number.isFinite(mow.durationSeconds) && mow.durationSeconds > 0) {
      seconds += mow.durationSeconds;
    }
  }
  return { hours: seconds / 3600, everChecked: since !== -Infinity };
}

const formatRain = (inches: number) => `${inches.toFixed(1)} in`;

/**
 * The items for this mow, in priority order and capped. `hocInches` is the
 * card's height of cut when the list is computed (null or undefined: unset).
 * A rule whose data is missing stays quiet; nothing here throws.
 */
export function computeChecklist(input: {
  now: number;
  /** The saved log (any order); the mow in progress is not in it. */
  mows: readonly ChecklistMow[];
  zones: readonly GrowthZone[];
  /** The grass growth cache's days, or null when there is none. */
  days: readonly DailyTemperature[] | null;
  /**
   * When those days were fetched. Rules 2 and 3 read today's forecast and
   * yesterday's rain, so they stay quiet unless the fetch is from today (an
   * older cache holds an old forecast for both).
   */
  fetchedAt: number | null;
  hocInches: number | null | undefined;
  equipment: readonly ChecklistEquipment[];
  max: number;
}): ChecklistItem[] {
  const { now, mows, zones, days, equipment } = input;
  const hoc =
    typeof input.hocInches === 'number' && Number.isFinite(input.hocInches)
      ? input.hocInches
      : null;
  const items: ChecklistItem[] = [];
  const today = localDayKey(now);
  const fetchedToday =
    input.fetchedAt !== null && days !== null && localDayKey(input.fetchedAt) === today;
  const byDay = new Map((fetchedToday ? days : []).map((d) => [d.date, d]));

  // 1. Raise the deck after a long gap (growth well past the usual).
  if (days !== null) {
    const growth = computeGrowth({ days, zones, mows, now });
    if (
      growth.kind === 'ready' &&
      growth.usual !== null &&
      growth.growingDays >= RAISE_DECK_FACTOR * growth.usual &&
      (hoc === null || hoc < HOC_MAX)
    ) {
      const reason =
        `It has grown a lot since ${formatDayKey(growth.lastMowDay)}. ` +
        'Cutting more than a third stresses the grass.';
      if (hoc !== null) {
        const hocTo = clampHoc(Math.min(HOC_MAX, hoc + RAISE_DECK_STEP_IN));
        items.push({ id: 'raise_deck', title: `Raise to ${formatHoc(hocTo)} for this cut`, reason, hocTo });
      } else {
        items.push({ id: 'raise_deck', title: 'Raise the deck a notch for this cut', reason });
      }
    }
  }

  // 2. Mow tall in heat (cool-season lawns), never beside rule 1.
  const high = byDay.get(today)?.highF;
  if (
    !items.some((i) => i.id === 'raise_deck') &&
    lawnGrassClass(zones) === 'cool' &&
    typeof high === 'number' &&
    high >= HEAT_HIGH_F &&
    hoc !== null &&
    hoc < HEAT_HOC_IN
  ) {
    const grass = lawnGrassTypeName(zones) ?? 'Cool-season grass';
    items.push({
      id: 'heat_hoc',
      title: `Mow at ${formatHoc(HEAT_HOC_IN)} in this heat`,
      reason: `${grass} holds up to heat better when it is left tall.`,
      hocTo: HEAT_HOC_IN,
    });
  }

  // 3. Wet clippings after rain (both days' amounts known).
  const rainToday = byDay.get(today)?.rainIn;
  const rainYesterday = byDay.get(addDays(today, -1))?.rainIn;
  if (typeof rainToday === 'number' && typeof rainYesterday === 'number') {
    const total = rainToday + rainYesterday;
    if (total >= WET_RAIN_IN) {
      items.push({
        id: 'wet_grass',
        title: 'Expect wet clippings',
        reason: `${formatRain(total)} of rain since yesterday. Bag or side-discharge, and watch for ruts.`,
      });
    }
  }

  // 4. Sharpen the blade every 20 mowing hours.
  const blade = hoursSinceCheck(mows, 'sharpen_blade');
  if (blade.hours >= SHARPEN_BLADE_HOURS) {
    const since = blade.everChecked ? 'the last sharpening' : 'you started logging';
    items.push({
      id: 'sharpen_blade',
      title: 'Sharpen the mower blade',
      reason: `${Math.floor(blade.hours)} hours of mowing since ${since}.`,
    });
  }

  // 5. Change a gas mower's oil every 50 mowing hours.
  if (equipment.some((e) => e.type === 'mower' && e.powerSource === 'gas')) {
    const oil = hoursSinceCheck(mows, 'change_oil');
    if (oil.hours >= CHANGE_OIL_HOURS) {
      const since = oil.everChecked ? 'the last change' : 'you started logging';
      items.push({
        id: 'change_oil',
        title: 'Change the mower oil',
        reason: `${Math.floor(oil.hours)} hours of mowing since ${since}.`,
      });
    }
  }

  return items.slice(0, Math.max(0, input.max));
}
