/**
 * Core persisted domain model.
 *
 * See Decision D-005: Property is the account primitive, not User. A User has
 * many Properties; each Property has many Mows. Every Mow MUST belong to a
 * Property — no orphan mows, ever.
 */

import type { ChecklistId } from '../checklist/checklist';
import type { EquipmentType } from '../equipment/models';
import type { Weather } from '../weather/WeatherService';
import type { Activity } from '../activity/ActivityService';
import type { LeafMethod } from './job';
import type { PreEmergentDetails } from './preEmergent';

/** A `[longitude, latitude]` coordinate pair, GeoJSON axis order. */
export type Position = [number, number];

/**
 * One named lawn zone — an independent polygon with its own denormalized area.
 * A lawn is a set of zones (front yard, back yard, …) whose areas sum to the
 * total. Replaces the old single `Property.boundary` (v8 restructure).
 */
export interface Zone {
  id: string;
  /** User-facing label ("Lawn", "Zone 2", …). Editable; not validated. */
  name: string;
  /**
   * Ordered, OPEN ring of vertices (the closing edge back to the first point is
   * implied, never stored). Same vertex format as the old boundary.
   */
  vertices: Position[];
  /**
   * Area in square feet, derived from `vertices`. Recomputed on every write and
   * stored; readers use this value and NEVER recompute from vertices.
   */
  areaSqFt: number;
  /**
   * Optional grass type (from the curated GRASS_TYPES list, "Other" included).
   * Absent means "not set". Never required, never prompted. Reserved as the
   * future input to GDD cadence recommendations — nothing computes from it yet.
   */
  grassType?: string;
}

/** A place that gets mowed. A Property has a set of lawn zones (D-005). */
export interface Property {
  id: string;
  name: string;
  /** epoch ms when the Property was created */
  createdAt: number;
  /**
   * The lawn as a set of named zones. Total lawn area is the sum of zone areas.
   * Empty means no lawn has been traced yet. Migrated from the old single
   * `boundary` at v8: the old polygon becomes a single "Lawn" zone.
   */
  zones: Zone[];
  /**
   * Optional, user-DISCLOSED location shown on the Profile header (v15). Never
   * geocoded and never derived from the polygon/centroid — the user types/picks
   * these (D-069: location is disclosure only). Absent = not disclosed.
   *
   * City / region are trimmed free text, capped ~40 chars; an empty or
   * whitespace-only entry is stored as ABSENT, never "" (see normalizeLocationPatch).
   */
  locationCity?: string;
  /** Labeled "State / Region" in the UI. Trimmed free text, ~40-char cap. */
  locationRegion?: string;
  /**
   * ISO 3166-1 alpha-2 country CODE (e.g. "US", "NL"), selected from the bundled
   * list — never free text. Display names resolve from that list at render time.
   */
  locationCountry?: string;
  /**
   * USDA hardiness zone, a value from the bundled 1a–13b list (e.g. "8a"),
   * user-selected from a chip row — never free text and never derived from the
   * polygon (D-069). Absent = not disclosed.
   */
  hardinessZone?: string;
}

/** A completed, persisted mow. Always tied to exactly one Property (D-005). */
export interface Mow {
  id: string;
  propertyId: string;
  /** epoch ms when the mow started */
  startedAt: number;
  /** epoch ms when the mow ended */
  endedAt: number;
  /** whole seconds elapsed */
  durationSeconds: number;
  /** optional free-form note typed on the Save Mow screen */
  notes?: string;
  /**
   * Optional height of cut, in inches (e.g. 2.5). Absent means "not set" — the
   * field is skippable on save and never blocks it. Constrained to the
   * 0.5"–4.5" range in 0.25" steps by the input; see src/mow/hoc.ts.
   */
  hocInches?: number;
  /**
   * Optional count of clippings bags collected (whole number, 0–20). Absent
   * means "not recorded"; a recorded `0` is a valid, distinct value (mulched and
   * bagged nothing). Entered at save time and freely editable — this is a
   * save-time field, NOT capture-only provenance like weather/activity, so an
   * edit may change or clear it. See src/mow/bags.ts.
   */
  clippingBags?: number;
  /**
   * Job types performed on this mow (mow / trim / edge / blow). Absent/empty
   * means none. These are plain enum VALUES, not references to Equipment
   * entities (D-037): job history records what was done and is deliberately
   * independent of the garage, so deleting equipment never affects it. Reuses
   * the EquipmentType union purely as the shared job vocabulary. See
   * src/mow/tools.ts.
   */
  toolTypes?: EquipmentType[];
  /**
   * What this session was (v16). ABSENT means a mow, which is every record
   * before v16 and every mow since: only a leaf cleanup stores the field, so
   * `'mow'` is never written. Read it through sessionJob (src/mow/job.ts), which
   * treats anything malformed as a mow. A leaf cleanup counts toward the week
   * streak, hours, and distance, and stays out of mow-only stats (D-096).
   * Save-time editable. A leaf cleanup stores no `hocInches` and no `toolTypes`.
   * v17 adds `'pre_emergent'`, counted the same way (not a mow); it stores no
   * `hocInches`, `toolTypes`, `clippingBags`, or `leafMethods`.
   */
  job?: 'leaf_cleanup' | 'pre_emergent';
  /**
   * How the leaves were handled (sweeper / blower / mulching mower), deduped
   * and canonically ordered. Leaf cleanups only; absent means none recorded.
   * Never an empty array. See normalizeLeafMethods.
   */
  leafMethods?: LeafMethod[];
  /**
   * A pre-emergent application's product, rate, and watered in (v17).
   * Pre-emergents only; absent when nothing was entered. Read it through
   * preEmergentOf (src/mow/preEmergent.ts), which drops malformed parts.
   */
  preEmergent?: PreEmergentDetails;
  /**
   * Smart checklists items checked on the Before you mow card (v18, D-117),
   * carried through Save mow. Absent when none was checked; never edited
   * after the save. Read it through checksOf (src/checklist/checklist.ts),
   * which drops unknown ids. Rules 4 and 5 count mowing hours from it.
   */
  checks?: ChecklistId[];
  /**
   * Optional before/after photos of the lawn (D-057). Two independent, optional
   * slots — NOT a photo list. Each holds an APP-OWNED file URI (the picker's
   * temporary URI is copied + re-encoded into the app dir by the PhotoStore
   * before it is stored here; the record never holds image data, only a URI).
   * Absent means that slot has no photo. Save-time editable: freely replaced or
   * cleared, and the superseded file is deleted so nothing orphans. See
   * src/photos and the repository's copy/cleanup logic.
   */
  beforePhotoUri?: string;
  afterPhotoUri?: string;
  /**
   * Weather captured once at save time (capture-only provenance, D-040). Written
   * exactly once by the best-effort capture path (see captureWeatherForMow) and
   * NEVER edited, backfilled, or cleared afterwards. Absent means capture didn't
   * run or found no reading — the save never waits on or fails for weather.
   */
  weather?: Weather;
  /**
   * Steps + walking/running distance for the mow's timer window (capture-only
   * provenance). Set once, by the save-time capture (captureActivityForMow) or
   * by the late backfill of recent mows (backfillActivity, D-112), and NEVER
   * replaced, edited, or cleared. Absent means neither found data yet, the
   * window was too short, or HealthKit had nothing; the save never waits on it.
   */
  activity?: Activity;
  /**
   * Which lawn zones this mow covered — per-mow zone selection (D-050; the field
   * was reserved as D-036 pending this feature). Save-time editable.
   *
   * Semantics (settled):
   *  - ABSENT/undefined = the whole lawn, resolved AT READ TIME. If zones are
   *    later added or deleted, derived stats for an absent-zoneIds mow drift
   *    accordingly; the record itself never changes. This is deliberate (D-050
   *    reserved-null semantics) — we rejected snapshotting zone membership.
   *  - PRESENT = the mow covered exactly those zones. Efficiency sums those
   *    zones' areas; a referenced zone that is later deleted is dropped from the
   *    sum at read time (tolerant read, D-056) — never throws, never blocks.
   *
   * "All zones selected" deliberately collapses to ABSENT at write time (see the
   * save/edit flows): there is intentionally no way to store a full-membership
   * array, which would be snapshotting by the back door. Coverage resolution
   * lives in coveredAreaSqFt (src/lawn/zones.ts).
   */
  zoneIds?: string[];
}

/**
 * A mow before it has been persisted; the repository assigns the id. `weather`
 * and `activity` are omitted (provenance attached only by their capture paths).
 * `zoneIds` IS included — it's a save-time field set by the zone selector.
 */
export type NewMow = Omit<Mow, 'id' | 'weather' | 'activity'>;
