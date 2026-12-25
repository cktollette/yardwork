import { coveredAreaSqFt } from '../lawn/zones';
import { hasDrawableZone, type LawnArtZone } from '../lawn/lawnArtGeometry';
import { equipmentTypeLabel } from '../equipment/catalog';
import { bagsFilled } from '../mow/bags';
import { formatDuration, formatMowDate, formatTemp, formatThousands } from '../mow/format';
import {
  isLeafCleanup,
  isMowJob,
  isPreEmergent,
  jobNoun,
  leafMethodLabel,
  leafMethodsOf,
  sessionJob,
} from '../mow/job';
import { preEmergentOf, productAndRate } from '../mow/preEmergent';
import type { Mow, Zone } from '../mow/models';
import { needsShortMowConfirmation } from '../mow/mowValidation';
import { normalizeToolTypes } from '../mow/tools';

/**
 * Pure builder for the share card view-model (docs/design/redesign.md, Share
 * card). No UI, no I/O: given a saved session and the property's zones, it
 * returns the strings the card renders and the omit decisions.
 *
 * Three shapes (D-096, D-100):
 * - a mow: `MOW TIME` over the duration; sq ft, sq ft/min, temp; tools.
 * - a leaf cleanup with bags: `LEAVES BAGGED` over the count and `bags`;
 *   time, miles, temp; methods.
 * - a leaf cleanup with no bags: `LEAF CLEANUP TIME` over the duration;
 *   sq ft, miles, temp; methods.
 * - a pre-emergent with a lawn drawn: `PRE-EMERGENT` over the sq ft covered;
 *   time, temp; product and rate (docs/design/pre-emergent.md).
 * - a pre-emergent with no lawn: `PRE-EMERGENT TIME` over the duration; temp;
 *   product and rate.
 * - the season opener: `SEASON OPEN` over the year; sq ft, time, temp; product
 *   and rate.
 *
 * Copy is ASCII-only. Absent fields are omitted, never substituted: a stat with
 * no data is left out of `stats` and the rest share the width.
 */

/** One stat cell: value over label. */
export interface ShareCardStat {
  value: string;
  label: string;
}

/** What a card is of, as a category (the `card_shared` event, D-123). */
export type ShareCardKind = 'mow' | 'leaf_cleanup' | 'pre_emergent' | 'season_recap';

export interface ShareCardModel {
  /** What the card is of. Not drawn; the share sheet reports it with `card_shared`. */
  kind: ShareCardKind;
  /** The share sheet's title: `Share mow`, `Share leaf cleanup`, or `Share pre-emergent`. */
  sheetTitle: string;
  dateLabel: string;
  /** Uppercase label over the hero, e.g. `MOW TIME`. */
  eyebrow: string;
  /** The hero number: a duration (`42:18`), a bag count (`4`), or sq ft (`6,200`). */
  heroValue: string;
  /** `bags` / `bag` / `sq ft` beside the number; null when the hero is a duration. */
  heroUnit: string | null;
  /** 0 to 3 cells, in display order. */
  stats: ShareCardStat[];
  /**
   * Tools for a mow, methods for a leaf cleanup, joined with commas; product
   * and rate for a pre-emergent, joined with ` - `. Shown on the no-photo card
   * only. null => nothing at the left of the footer.
   */
  footerLabel: string | null;
  /** The covered zones that can be drawn, for the no-photo card. [] => no art. */
  artZones: LawnArtZone[];
  /**
   * The session's stored AFTER photo (app-owned, already downscaled and
   * EXIF-stripped by the PhotoStore, D-057) to fill the card, or null when it
   * has none. Never a camera-roll original.
   */
  backgroundPhotoUri: string | null;
}

type ZoneArea = Pick<Zone, 'id' | 'areaSqFt'>;

/**
 * Area covered per minute for one mow, or null when it can't be computed. A
 * leaf cleanup or a pre-emergent has no mowing pace (D-096): always null, so
 * it never shows a sq ft/min cell, never earns a best pace, and never sets the
 * bar for one.
 */
export function perMowSqFtPerMinute(mow: Mow, zones: ZoneArea[]): number | null {
  if (!isMowJob(mow)) return null;
  const area = coveredAreaSqFt(mow.zoneIds, zones);
  const minutes = mow.durationSeconds / 60;
  return area > 0 && minutes > 0 ? area / minutes : null;
}

/**
 * The best area-per-minute across the given mows (each measured against the SAME
 * zones). null when no mow has a computable rate.
 */
export function bestSqFtPerMinute(mows: Mow[], zones: ZoneArea[]): number | null {
  let best: number | null = null;
  for (const mow of mows) {
    const rate = perMowSqFtPerMinute(mow, zones);
    if (rate !== null && (best === null || rate > best)) best = rate;
  }
  return best;
}

/** Other mows with a computable rate needed before a "best pace yet" can be called. */
export const MIN_RATED_MOWS_FOR_BEST_PACE = 3;

/**
 * This mow's sq ft/min when it is a new personal best, otherwise null. It is a
 * best only when a lawn is drawn (the rate is computable), at least
 * MIN_RATED_MOWS_FOR_BEST_PACE OTHER mows in `allMows` have a computable rate,
 * and this mow's rate is strictly greater than every one of them (a tie is not
 * a new best). `allMows` may include `mow` itself; it is excluded by id.
 *
 * A mow short enough to trigger the short-mow confirm is probably a timer
 * mis-tap with an absurd rate: it never earns a best, and it is left out of
 * the rated mows the others are compared against.
 */
export function bestPaceYetSqFtPerMinute(
  mow: Mow,
  zones: ZoneArea[],
  allMows: Mow[],
): number | null {
  if (needsShortMowConfirmation(mow.durationSeconds)) return null;
  const rate = perMowSqFtPerMinute(mow, zones);
  if (rate === null) return null;
  const rated = allMows.filter(
    (other) =>
      other.id !== mow.id &&
      !needsShortMowConfirmation(other.durationSeconds) &&
      perMowSqFtPerMinute(other, zones) !== null,
  );
  if (rated.length < MIN_RATED_MOWS_FOR_BEST_PACE) return null;
  const previousBest = bestSqFtPerMinute(rated, zones);
  return previousBest !== null && rate > previousBest ? rate : null;
}

/** A zone as the builder needs it: area for the stats, vertices for the art. */
export type ShareCardZone = Pick<Zone, 'id' | 'areaSqFt'> & Partial<Pick<Zone, 'vertices'>>;

const isFiniteNumber = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);

/** The covered zones (absent zoneIds is the whole lawn) that can be drawn. */
function coveredArtZones(mow: Mow, zones: ShareCardZone[]): LawnArtZone[] {
  // Tolerant read: anything but an array of ids is the whole lawn.
  const ids: unknown = mow.zoneIds;
  const covered = Array.isArray(ids) ? zones.filter((z) => ids.includes(z.id)) : zones;
  return covered
    .filter((z) => Array.isArray(z.vertices))
    .map((z) => ({ id: z.id, vertices: z.vertices as LawnArtZone['vertices'] }))
    .filter((z) => hasDrawableZone([z]));
}

export interface ShareCardOptions {
  /**
   * The session is the current year's season opener (seasonOpener): the card
   * reads `SEASON OPEN` over the year (docs/design/pre-emergent.md, section 2).
   */
  seasonOpener?: boolean;
}

export function buildShareCardModel(
  mow: Mow,
  zones: ShareCardZone[],
  options: ShareCardOptions = {},
): ShareCardModel {
  const leaf = isLeafCleanup(mow);
  const duration = formatDuration(mow.durationSeconds);
  const area = coveredAreaSqFt(mow.zoneIds, zones);
  const areaCell: ShareCardStat | null =
    area > 0 ? { value: formatThousands(area), label: 'sq ft' } : null;
  const distance = mow.activity?.distanceMi;
  const milesCell: ShareCardStat | null = isFiniteNumber(distance)
    ? { value: distance.toFixed(2), label: 'miles' }
    : null;
  const tempF = mow.weather?.tempF;
  const tempCell: ShareCardStat | null = isFiniteNumber(tempF)
    ? { value: formatTemp(tempF), label: 'temp' }
    : null;

  let eyebrow: string;
  let heroValue = duration;
  let heroUnit: string | null = null;
  let cells: (ShareCardStat | null)[];
  let footer: string[];
  let footerSeparator = ', ';
  let sheetTitle = `Share ${jobNoun(sessionJob(mow))}`;

  if (isPreEmergent(mow)) {
    footer = [productAndRate(preEmergentOf(mow))].filter((x) => x.length > 0);
    footerSeparator = ' - ';
    if (options.seasonOpener) {
      sheetTitle = 'Share season open';
      eyebrow = 'SEASON OPEN';
      heroValue = String(new Date(mow.startedAt).getFullYear());
      cells = [areaCell, { value: duration, label: 'time' }, tempCell];
    } else if (areaCell !== null) {
      eyebrow = 'PRE-EMERGENT';
      heroValue = areaCell.value;
      heroUnit = 'sq ft';
      cells = [{ value: duration, label: 'time' }, tempCell];
    } else {
      eyebrow = 'PRE-EMERGENT TIME';
      cells = [tempCell];
    }
  } else if (leaf) {
    // At least one bag counts as bags, the Log card's rule (D-100).
    const bags = bagsFilled(mow.clippingBags);
    footer = leafMethodsOf(mow).map(leafMethodLabel);
    if (bags !== null) {
      eyebrow = 'LEAVES BAGGED';
      heroValue = String(bags);
      heroUnit = bags === 1 ? 'bag' : 'bags';
      cells = [{ value: duration, label: 'time' }, milesCell, tempCell];
    } else {
      eyebrow = 'LEAF CLEANUP TIME';
      cells = [areaCell, milesCell, tempCell];
    }
  } else {
    eyebrow = 'MOW TIME';
    // Same rate as Mow detail; null without a drawn lawn or a duration.
    const pace = perMowSqFtPerMinute(mow, zones);
    const paceCell: ShareCardStat | null =
      pace !== null && Number.isFinite(pace)
        ? { value: formatThousands(pace), label: 'sq ft/min' }
        : null;
    cells = [areaCell, paceCell, tempCell];
    footer = (normalizeToolTypes(mow.toolTypes) ?? []).map(equipmentTypeLabel);
  }

  return {
    kind: sessionJob(mow),
    sheetTitle,
    dateLabel: formatMowDate(mow.startedAt),
    eyebrow,
    heroValue,
    heroUnit,
    stats: cells.filter((c): c is ShareCardStat => c !== null),
    footerLabel: footer.length > 0 ? footer.join(footerSeparator) : null,
    artZones: coveredArtZones(mow, zones),
    backgroundPhotoUri: mow.afterPhotoUri ?? null,
  };
}
