import { CHECK_DONE_LABELS, checksOf } from '../checklist/checklist';
import type { StatCell } from '../components/StatRow';
import { hasDrawableZone } from '../lawn/lawnArtGeometry';
import { coveredAreaSqFt } from '../lawn/zones';
import { perMowSqFtPerMinute } from '../share/shareCardModel';
import {
  formatClockTime,
  formatDuration,
  formatMowDate,
  formatTemp,
  formatThousands,
  formatWeekday,
} from './format';
import { formatHoc } from './hoc';
import { isLeafCleanup, jobNoun, leafMethodLabel, leafMethodsOf, sessionJob } from './job';
import { formatRate, preEmergentOf } from './preEmergent';
import { seasonOpenerLabel } from './seasonOpener';
import type { Mow, Zone } from './models';
import { sessionBadgeLabels } from './tools';

/**
 * Pure view-model for the Mow detail read view. No UI, no I/O: given a stored
 * session and the lawn's current zones it returns every string the screen
 * shows and the omit decisions. A cell or row exists only when its value does;
 * nothing is ever a null, a dash, or a filler. Reads are tolerant: a malformed
 * value drops its cell, it never throws.
 */
export interface MowDetailModel {
  /** Header title: the session's date, e.g. "Nov 28, 2026". */
  title: string;
  /** "mow", "leaf cleanup", or "pre-emergent", for labels built by the screen. */
  noun: string;
  /** Summary eyebrow: "MOW TIME", "LEAF CLEANUP TIME", or "PRE-EMERGENT TIME". */
  eyebrow: string;
  duration: string;
  /** e.g. "Saturday - started 9:14 AM". */
  startedLine: string;
  /** sq ft, sq ft/min, height of cut. 0 to 3 cells. */
  lawnCells: StatCell[];
  /** steps, miles, cal (active calories from Health), bags. 0 to 4 cells. */
  effortCells: StatCell[];
  /** True when any effort cell was read from Apple Health, so the card says so (Apple 2.5.1). */
  fromHealth: boolean;
  /**
   * A pre-emergent's rows, in order, above Weather: Season (the season opener
   * only), Product, Rate, Watered in (each only when recorded). Empty for any
   * other job.
   */
  jobRows: { label: string; value: string }[];
  /** e.g. "58F - Clear", or null. */
  weather: string | null;
  /** Covered zone names, e.g. "Front, Back". Null on a lawn with fewer than 2 zones. */
  zones: string | null;
  /** "Tools" for a mow, "Method" for a leaf cleanup. */
  toolsLabel: 'Tools' | 'Method';
  /** Pill labels for that row; empty drops the row. */
  tools: string[];
  /** Smart checklists items checked before this mow, past tense; empty drops the `Done` row. */
  done: string[];
  notes: string | null;
  /** True when the details card has at least one row. */
  hasDetails: boolean;
  beforePhotoUri: string | null;
  afterPhotoUri: string | null;
  /** The zones this session covered that can be drawn (for the no-photo hero). */
  artZones: Zone[];
  /** e.g. "Whole lawn - Front, Back", "Whole lawn", or "Front". Null with no art. */
  artCaption: string | null;
  /** "Share mow", "Share leaf cleanup", or "Share pre-emergent". */
  shareLabel: string;
}

const isFiniteNumber = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);
const nonEmpty = (s: unknown): string | null =>
  typeof s === 'string' && s.trim() ? s.trim() : null;

export function buildMowDetailModel(
  mow: Mow,
  zones: Zone[],
  options: { seasonOpener?: boolean } = {},
): MowDetailModel {
  const leaf = isLeafCleanup(mow);
  const job = sessionJob(mow);
  const noun = jobNoun(job);

  const lawnCells: StatCell[] = [];
  const area = coveredAreaSqFt(mow.zoneIds, zones);
  if (area > 0) lawnCells.push({ value: formatThousands(area), label: 'sq ft' });
  // null for a leaf cleanup: it has no mowing pace (D-096).
  const pace = perMowSqFtPerMinute(mow, zones);
  if (pace !== null && Number.isFinite(pace)) {
    lawnCells.push({ value: formatThousands(pace), label: 'sq ft/min' });
  }
  if (job === 'mow' && isFiniteNumber(mow.hocInches)) {
    lawnCells.push({ value: formatHoc(mow.hocInches), label: 'height of cut' });
  }

  const effortCells: StatCell[] = [];
  if (isFiniteNumber(mow.activity?.steps)) {
    effortCells.push({ value: formatThousands(mow.activity.steps), label: 'steps' });
  }
  if (isFiniteNumber(mow.activity?.distanceMi)) {
    effortCells.push({ value: mow.activity.distanceMi.toFixed(2), label: 'miles' });
  }
  // Active calories ride along with the activity capture when Health has them (schema v14);
  // they were stored but never shown. Under 1 is no reading, not a stat.
  const rawKcal = mow.activity?.activeEnergyKcal;
  const kcal = isFiniteNumber(rawKcal) ? Math.round(rawKcal) : 0;
  if (kcal >= 1) {
    const value = formatThousands(kcal);
    effortCells.push({
      value,
      label: 'cal',
      a11yLabel: kcal === 1 ? '1 calorie' : `${value} calories`,
    });
  }
  // Everything so far came from Health; bags are typed in.
  const fromHealth = effortCells.length > 0;
  if (job !== 'pre_emergent' && isFiniteNumber(mow.clippingBags)) {
    effortCells.push({ value: mow.clippingBags, label: mow.clippingBags === 1 ? 'bag' : 'bags' });
  }

  const condition = nonEmpty(mow.weather?.condition);
  const weather = isFiniteNumber(mow.weather?.tempF)
    ? [formatTemp(mow.weather.tempF), condition].filter(Boolean).join(' - ')
    : null;

  // The zones this session covered that still exist. Absent zoneIds is the
  // whole lawn, resolved now (see models.ts).
  const covered =
    mow.zoneIds == null ? zones : zones.filter((z) => (mow.zoneIds as string[]).includes(z.id));
  const coveredNames = covered.map((z) => z.name).join(', ');
  const wholeLawn = zones.length > 0 && covered.length === zones.length;
  // A one-zone lawn has nothing to tell apart (single-zone suppression).
  const zonesRow = zones.length >= 2 && covered.length > 0 ? coveredNames : null;

  const artZones = covered.filter((z) => hasDrawableZone([z]));
  let artCaption: string | null = null;
  if (artZones.length > 0) {
    if (!wholeLawn) artCaption = coveredNames;
    else artCaption = zones.length >= 2 ? `Whole lawn - ${coveredNames}` : 'Whole lawn';
  }

  const tools = leaf ? leafMethodsOf(mow).map(leafMethodLabel) : sessionBadgeLabels(mow);
  const notes = nonEmpty(mow.notes);
  const done = checksOf(mow).map((id) => CHECK_DONE_LABELS[id]);

  const jobRows: { label: string; value: string }[] = [];
  if (job === 'pre_emergent') {
    if (options.seasonOpener) {
      jobRows.push({ label: 'Season', value: seasonOpenerLabel(mow.startedAt) });
    }
    const details = preEmergentOf(mow);
    if (details.product) jobRows.push({ label: 'Product', value: details.product });
    if (details.rate) jobRows.push({ label: 'Rate', value: formatRate(details.rate) });
    if (details.wateredIn !== undefined) {
      jobRows.push({ label: 'Watered in', value: details.wateredIn ? 'Yes' : 'No' });
    }
  }

  return {
    title: formatMowDate(mow.startedAt),
    noun,
    eyebrow: `${noun.toUpperCase()} TIME`,
    duration: formatDuration(mow.durationSeconds),
    startedLine: `${formatWeekday(mow.startedAt)} - started ${formatClockTime(mow.startedAt)}`,
    lawnCells,
    effortCells,
    fromHealth,
    jobRows,
    weather,
    zones: zonesRow,
    toolsLabel: leaf ? 'Method' : 'Tools',
    tools,
    done,
    notes,
    hasDetails:
      jobRows.length > 0 ||
      weather !== null ||
      zonesRow !== null ||
      tools.length > 0 ||
      done.length > 0 ||
      notes !== null,
    beforePhotoUri: nonEmpty(mow.beforePhotoUri),
    afterPhotoUri: nonEmpty(mow.afterPhotoUri),
    artZones,
    artCaption,
    shareLabel: `Share ${noun}`,
  };
}
