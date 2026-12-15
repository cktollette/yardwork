import * as Location from 'expo-location';
import { polygonCentroid } from '../lawn/centroid';
import { poolZoneVertices } from '../lawn/zones';
import type { Zone } from '../mow/models';

/**
 * The one coordinate weather lookups use (the weather stamp and grass growth):
 *   1. the lawn centroid, the vertex-average of all vertices pooled across
 *      every zone (no permission needed); else
 *   2. the device's last known position, but ONLY if location permission is
 *      already granted. Never prompts.
 * Null when neither yields a coordinate. Services round it before sending.
 */
export async function resolveLawnCoordinate(
  zones: readonly Zone[],
): Promise<{ lat: number; lon: number } | null> {
  // polygonCentroid([]) is null, so a lawn with no zones falls through to
  // device location unchanged.
  const centroid = polygonCentroid(poolZoneVertices(zones as Zone[]));
  if (centroid) {
    const [lon, lat] = centroid;
    return { lat, lon };
  }
  // A non-granted status (denied or undetermined) means location is unavailable.
  const { status } = await Location.getForegroundPermissionsAsync();
  if (status !== 'granted') return null;
  const last = await Location.getLastKnownPositionAsync();
  if (!last) return null;
  return { lat: last.coords.latitude, lon: last.coords.longitude };
}
