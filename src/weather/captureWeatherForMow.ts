import { resolveLawnCoordinate } from './lawnCoordinate';
import { weatherService } from './OpenWeatherService';
import { mowRepository, propertyRepository } from '../mow/asyncStorageRepositories';

/**
 * Best-effort weather capture for a just-saved mow.
 *
 * Called fire-and-forget AFTER the save has already succeeded — never awaited by
 * the save flow. It carries zero ability to block, delay, or fail a save: the
 * whole body is wrapped so it can never throw or reject into its caller, and
 * every "no data" branch returns silently.
 *
 * Weather is capture-only provenance (D-040): written once here, never in edits.
 */

/**
 * Refuse capture if more than this long has elapsed since the save. Because the
 * caller passes the invocation time, this guard is independent of whether mow
 * timestamps are start- or stop-based — it exists so no future code path can
 * misuse capture to backfill weather onto an old record.
 */
export const MAX_CAPTURE_AGE_MS = 30 * 60 * 1000;

/** Dev-only diagnostic for the silent null paths (#26). No-op in production. */
function warn(message: string): void {
  if (__DEV__) console.warn(`[weather] ${message}`);
}

/** The lawn's coordinate for the stamp (shared with grass growth). */
async function resolveCoordinates(): Promise<{ lat: number; lon: number } | null> {
  const property = await propertyRepository.getOrCreateDefault();
  return resolveLawnCoordinate(property.zones);
}

export async function captureWeatherForMow(
  mowId: string,
  savedAtMs: number = Date.now(),
): Promise<void> {
  try {
    // Recency guard — never capture for a stale save.
    if (Date.now() - savedAtMs > MAX_CAPTURE_AGE_MS) {
      warn('skip: save is older than the capture window');
      return;
    }

    const coords = await resolveCoordinates();
    if (!coords) {
      warn('skip: no coordinates — no lawn zones and no granted last-known location');
      return;
    }

    const weather = await weatherService.getCurrentConditions(coords.lat, coords.lon);
    if (!weather) return; // OpenWeatherService already logged the reason

    await mowRepository.attachWeather(mowId, weather);
  } catch {
    // Best-effort: any failure anywhere is swallowed so capture can never
    // surface an error into the save flow that scheduled it.
  }
}
