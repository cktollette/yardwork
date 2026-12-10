import { coveredAreaSqFt } from '../lawn/zones';
import { bagsFilled } from './bags';
import {
  formatDuration,
  formatMonthHeading,
  formatMowDayHeading,
  formatTemp,
  formatThousands,
} from './format';
import { formatHoc } from './hoc';
import {
  isLeafCleanup,
  isPreEmergent,
  LEAF_CLEANUP_LABEL,
  leafMethodLabel,
  leafMethodsOf,
  PRE_EMERGENT_LABEL,
} from './job';
import { formatRate, preEmergentOf } from './preEmergent';
import type { Mow, Zone } from './models';
import { sessionBadgeLabels } from './tools';

/**
 * Pure view-models for the Log feed: the month groups and what one card shows.
 * No UI, no I/O. Everything is read tolerantly: a value that is missing or
 * malformed drops its stat or pill, it never throws and never shows a filler.
 */

export interface LogStat {
  value: string;
  label: string;
}

export interface LogCardModel {
  /** Eyebrow, e.g. "NOV 28 - SATURDAY". */
  heading: string;
  /** "Leaf cleanup" for a leaf cleanup; null for a mow (a mow needs no label). */
  jobLabel: string | null;
  /**
   * Time always; then sq ft (a mow) or bags (a leaf cleanup that filled some,
   * else its sq ft); then miles. Each only when its data exists.
   */
  stats: LogStat[];
  /** The After photo, or null. */
  photoUri: string | null;
  /** HOC, temp, then tools (a mow) or methods (a leaf cleanup). */
  pills: string[];
  /**
   * `Season opener` on the current year's season opener, drawn first in the
   * primary edge style (good news); null otherwise.
   */
  seasonPill: string | null;
  /** The note, or null. Never a "No notes" filler. */
  notes: string | null;
  /** One spoken sentence for the whole card. */
  accessibilityLabel: string;
}

export interface LogSection {
  /** Stable key, e.g. "2026-10" (year and zero-based month). */
  key: string;
  /** Eyebrow, e.g. "NOVEMBER 2026". */
  title: string;
  /** e.g. "4 mows", "1 mow", "3 mows - 1 leaf cleanup", "2 leaf cleanups". */
  countLabel: string;
  data: Mow[];
}

const isFiniteNumber = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);

function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

/**
 * The count on the right of a month heading. A leaf cleanup and a pre-emergent
 * are not mows (D-096), so each is counted on its own after the mows, never
 * folded into the mow count: `3 mows - 1 leaf cleanup - 1 pre-emergent`.
 */
export function monthCountLabel(sessions: Mow[]): string {
  const leaf = sessions.filter(isLeafCleanup).length;
  const pre = sessions.filter(isPreEmergent).length;
  const mows = sessions.length - leaf - pre;
  const parts: string[] = [];
  if (mows > 0 || (leaf === 0 && pre === 0)) parts.push(plural(mows, 'mow', 'mows'));
  if (leaf > 0) parts.push(plural(leaf, 'leaf cleanup', 'leaf cleanups'));
  if (pre > 0) parts.push(plural(pre, 'pre-emergent', 'pre-emergents'));
  return parts.join(' - ');
}

/**
 * Group sessions by the local calendar month they started in, newest month
 * first and newest session first inside a month. Sorts a copy, so the input
 * order does not matter and is not changed. A session whose start is not a
 * finite number is dropped and dev-logged.
 */
export function groupMowsByMonth(sessions: Mow[]): LogSection[] {
  // A session with no usable start cannot be dated: leave it out, never throw.
  const dated = sessions.filter((session) => isFiniteNumber(session.startedAt));
  if (__DEV__ && dated.length !== sessions.length) {
    console.warn(`[log] dropped ${sessions.length - dated.length} session(s) with no start time`);
  }
  const sorted = dated.sort((a, b) => b.startedAt - a.startedAt);
  const sections: LogSection[] = [];
  for (const session of sorted) {
    const d = new Date(session.startedAt);
    const key = `${d.getFullYear()}-${d.getMonth()}`;
    const last = sections[sections.length - 1];
    if (last && last.key === key) last.data.push(session);
    else {
      sections.push({
        key,
        title: formatMonthHeading(session.startedAt),
        countLabel: '',
        data: [session],
      });
    }
  }
  for (const section of sections) section.countLabel = monthCountLabel(section.data);
  return sections;
}

/** What one feed card shows for a session, given the lawn's current zones. */
export function buildLogCard(
  mow: Mow,
  zones: Pick<Zone, 'id' | 'areaSqFt'>[],
  options: { seasonOpener?: boolean } = {},
): LogCardModel {
  const leaf = isLeafCleanup(mow);
  const pre = isPreEmergent(mow);

  const stats: LogStat[] = [{ value: formatDuration(mow.durationSeconds), label: 'time' }];
  // The middle stat is activity-aware (D-100): a mow shows the area it covered,
  // a leaf cleanup shows the bags it filled. A leaf cleanup with no bags (none
  // recorded, or a recorded zero: mulched in place) falls back to the area, and
  // with neither the stat is omitted, never dashed.
  const bags = leaf ? bagsFilled(mow.clippingBags) : null;
  const area = coveredAreaSqFt(mow.zoneIds, zones);
  if (bags !== null) stats.push({ value: String(bags), label: bags === 1 ? 'bag' : 'bags' });
  else if (area > 0) stats.push({ value: formatThousands(area), label: 'sq ft' });
  const miles = mow.activity?.distanceMi;
  if (isFiniteNumber(miles)) stats.push({ value: miles.toFixed(2), label: 'miles' });

  const pills: string[] = [];
  if (pre) {
    // A pre-emergent's pills are what went down: product, rate, and watered in
    // (only when answered yes).
    const details = preEmergentOf(mow);
    if (details.product) pills.push(details.product);
    if (details.rate) pills.push(formatRate(details.rate));
    if (details.wateredIn === true) pills.push('Watered in');
  } else {
    if (!leaf && isFiniteNumber(mow.hocInches)) pills.push(formatHoc(mow.hocInches));
    if (isFiniteNumber(mow.weather?.tempF)) pills.push(formatTemp(mow.weather.tempF));
    // The job is named in the heading row, so a leaf cleanup's pills are only
    // its methods; a mow's are its tools.
    pills.push(...(leaf ? leafMethodsOf(mow).map(leafMethodLabel) : sessionBadgeLabels(mow)));
  }

  const notes = typeof mow.notes === 'string' && mow.notes.trim() ? mow.notes.trim() : null;
  const heading = formatMowDayHeading(mow.startedAt);
  const jobLabel = leaf ? LEAF_CLEANUP_LABEL : pre ? PRE_EMERGENT_LABEL : null;

  return {
    heading,
    jobLabel,
    stats,
    photoUri: typeof mow.afterPhotoUri === 'string' && mow.afterPhotoUri ? mow.afterPhotoUri : null,
    pills,
    seasonPill: pre && options.seasonOpener ? 'Season opener' : null,
    notes,
    accessibilityLabel: [
      jobLabel ?? 'Mow',
      heading.replace(' - ', ', '),
      ...stats.map((s) => `${s.value} ${s.label}`),
    ].join(', '),
  };
}
