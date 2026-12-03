import type { Position, Zone } from '../mow/models';
import { MIGRATED_ZONE_NAME } from './migrateProperty';

/**
 * Pure helpers over a lawn's set of zones.
 */

/**
 * Default name for a newly added zone given how many zones already exist.
 * The first zone is "Lawn" (matching the migrated single-polygon name); every
 * one after that is "Zone 2", "Zone 3", … Names are freely editable later.
 */
export function defaultZoneName(existingCount: number): string {
  return existingCount === 0 ? MIGRATED_ZONE_NAME : `Zone ${existingCount + 1}`;
}

/**
 * Total lawn area in square feet — the sum of every zone's stored area. Empty
 * lawn (no zones) sums to 0. Each zone's areaSqFt was computed on write, so this
 * never recomputes geometry.
 */
export function totalAreaSqFt(zones: Zone[]): number {
  return zones.reduce((sum, zone) => sum + zone.areaSqFt, 0);
}

/**
 * The area (sq ft) a mow covered, from its zone selection (D-050):
 *   - absent/undefined zoneIds → the WHOLE lawn (sum of every current zone).
 *     Resolved here at read time, so it drifts as zones are added/removed.
 *   - present zoneIds → the sum of the areas of the referenced zones that STILL
 *     EXIST. A referenced-but-deleted zone is silently dropped (tolerant read,
 *     D-056) — never throws. All referenced zones gone (or an empty list) → 0.
 * Zones need only `{ id, areaSqFt }`; Mow.zoneIds is never mutated by reads.
 */
export function coveredAreaSqFt(
  zoneIds: string[] | null | undefined,
  zones: Pick<Zone, 'id' | 'areaSqFt'>[],
): number {
  if (zoneIds == null) return totalAreaSqFt(zones as Zone[]);
  const covered = new Set(zoneIds);
  return zones.reduce((sum, z) => (covered.has(z.id) ? sum + z.areaSqFt : sum), 0);
}

/**
 * One-line coverage summary for a zone selection, e.g. "Whole lawn - 6,200 sq ft"
 * when every zone is selected or "Front, Back - 4,100 sq ft" for a subset
 * (names in lawn order). The area segment is dropped when the selection has no
 * positive area, and the result is null when nothing remains: no lawn drawn
 * means no line at all, never a filler.
 */
export function coverageSummary(
  zones: Pick<Zone, 'id' | 'name' | 'areaSqFt'>[],
  selectedIds: string[],
): string | null {
  if (zones.length === 0) return null;
  const chosen = new Set(selectedIds);
  const selected = zones.filter((z) => chosen.has(z.id));
  if (selected.length === 0) return null;
  const names =
    selected.length === zones.length ? 'Whole lawn' : selected.map((z) => z.name).join(', ');
  const area = selected.reduce((sum, z) => sum + z.areaSqFt, 0);
  // `area > 0` is also false for NaN, so a malformed zone drops the segment.
  return area > 0 ? `${names} - ${Math.round(area).toLocaleString('en-US')} sq ft` : names;
}

/**
 * All vertices across all zones, flattened into one list. Used to pick a single
 * weather point for the whole lawn: pooling every zone's vertices into the
 * vertex-average centroid puts the point in the middle of the traced area,
 * whichever zones exist. Empty lawn → empty list (caller falls back to device
 * location).
 */
export function poolZoneVertices(zones: Zone[]): Position[] {
  return zones.flatMap((zone) => zone.vertices);
}
