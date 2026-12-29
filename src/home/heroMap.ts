import type { LawnArtZone } from '../lawn/lawnArtGeometry';

/**
 * Pure helpers for the map picture on Home's heroes (bold-home.md, "The
 * map"). No Mapbox import, so they test without a device.
 */

type Position = [number, number];

const validVertex = (v: unknown): v is Position =>
  Array.isArray(v) &&
  v.length >= 2 &&
  Number.isFinite(v[0]) &&
  Number.isFinite(v[1]) &&
  Math.abs(v[0] as number) <= 180 &&
  Math.abs(v[1] as number) <= 90;

/** The zones the map can draw: three or more valid vertices. Others are left out. */
export function mapZones(zones: readonly LawnArtZone[]): LawnArtZone[] {
  return zones
    .map((z) => ({ ...z, vertices: z.vertices.filter(validVertex) }))
    .filter((z) => z.vertices.length >= 3);
}

/** The bounding box of every vertex, `ne` and `sw` as Mapbox's camera takes them. */
export function zonesBounds(zones: readonly LawnArtZone[]): { ne: Position; sw: Position } | null {
  let minLng = Infinity;
  let minLat = Infinity;
  let maxLng = -Infinity;
  let maxLat = -Infinity;
  for (const z of zones) {
    for (const [lng, lat] of z.vertices) {
      minLng = Math.min(minLng, lng);
      minLat = Math.min(minLat, lat);
      maxLng = Math.max(maxLng, lng);
      maxLat = Math.max(maxLat, lat);
    }
  }
  if (!Number.isFinite(minLng)) return null;
  return { ne: [maxLng, maxLat], sw: [minLng, minLat] };
}

/** One FeatureCollection of closed polygons, for the hero's single `ShapeSource`. */
export function zonesShape(zones: readonly LawnArtZone[]): GeoJSON.FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: zones.map((z) => ({
      type: 'Feature',
      id: z.id,
      properties: {},
      geometry: { type: 'Polygon', coordinates: [[...z.vertices, z.vertices[0]]] },
    })),
  };
}

/** The map needs the public Mapbox token; without it (tests, a bare dev build) it stays plain. */
export function mapAvailable(): boolean {
  const token = process.env.EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN;
  return typeof token === 'string' && token.trim().length > 0;
}
