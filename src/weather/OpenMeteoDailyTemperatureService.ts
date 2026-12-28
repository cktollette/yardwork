import type {
  DailyTemperature,
  DailyTemperatureRange,
  DailyTemperatureService,
} from './DailyTemperatureService';
import { coarseCoordinate } from './coarseCoordinate';

/**
 * Open-Meteo-backed DailyTemperatureService.
 *
 * The ONLY place Open-Meteo's request and response shape appear. With the
 * commercial key (`EXPO_PUBLIC_OPEN_METEO_API_KEY`, set in the EAS production
 * environment since 2026-12-28) requests go to the paid host with an `apikey`
 * parameter; without it (local development, tests) they go to the free,
 * non-commercial host (item 18a). The key is never logged. Every failure
 * collapses to `null`, and the coordinate is rounded to about 1 km before it
 * is sent, as for current weather (#94).
 */

const FREE_ENDPOINT = 'https://api.open-meteo.com/v1/forecast';
const PAID_ENDPOINT = 'https://customer-api.open-meteo.com/v1/forecast';

/**
 * The forecast URL's base and key parameter: the paid host when a key is set,
 * the free host otherwise. A blank key counts as none.
 */
export function openMeteoEndpoint(apiKey: string | undefined): { base: string; keyParam: string } {
  const key = typeof apiKey === 'string' ? apiKey.trim() : '';
  return key === ''
    ? { base: FREE_ENDPOINT, keyParam: '' }
    : { base: PAID_ENDPOINT, keyParam: `&apikey=${encodeURIComponent(key)}` };
}

/** Open-Meteo's limits for the forecast endpoint. */
export const MAX_PAST_DAYS = 92;
export const MAX_FORECAST_DAYS = 16;

/** Abort the request if Open-Meteo hasn't answered within this budget. */
const TIMEOUT_MS = 5000;

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** The free-host warning shows once per launch, not on every request. */
let warnedFree = false;

/** Dev-only diagnostic for the silent null paths. No-op in production. */
function warn(message: string): void {
  if (__DEV__) console.warn(`[daily-temps] ${message}`);
}

function clampDays(value: number, max: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(max, Math.max(0, Math.floor(value)));
}

const isTemp = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isRain = (v: unknown): v is number => isTemp(v) && v >= 0;

/**
 * Parse the `daily` block into days, oldest first, or null when the block is
 * malformed. A day with a missing or non-numeric high or low, or a malformed
 * date, is dropped (and dev-logged); a high below its low is dropped too.
 * Days asked for with none usable is null (no data), never an empty list
 * that a sum would read as no growth.
 */
export function parseDailyTemperatures(data: unknown): DailyTemperature[] | null {
  if (typeof data !== 'object' || data === null) return null;
  const daily = (data as { daily?: unknown }).daily;
  if (typeof daily !== 'object' || daily === null) return null;
  const {
    time,
    temperature_2m_max: highs,
    temperature_2m_min: lows,
    precipitation_sum: rain,
  } = daily as {
    time?: unknown;
    temperature_2m_max?: unknown;
    temperature_2m_min?: unknown;
    precipitation_sum?: unknown;
  };
  if (!Array.isArray(time) || !Array.isArray(highs) || !Array.isArray(lows)) return null;
  if (highs.length !== time.length || lows.length !== time.length) return null;
  // Rain is optional: a missing or misshapen block costs only the rain, never
  // the temperatures the growth card needs.
  const rainDays = Array.isArray(rain) && rain.length === time.length ? rain : null;
  if (rain !== undefined && rainDays === null) warn('ignored a malformed precipitation_sum');

  const days: DailyTemperature[] = [];
  let dropped = 0;
  time.forEach((date, i) => {
    const highF = highs[i];
    const lowF = lows[i];
    if (typeof date !== 'string' || !DAY.test(date) || !isTemp(highF) || !isTemp(lowF)) {
      dropped += 1;
      return;
    }
    if (highF < lowF) {
      dropped += 1;
      return;
    }
    const rainIn = rainDays?.[i];
    days.push(isRain(rainIn) ? { date, highF, lowF, rainIn } : { date, highF, lowF });
  });
  if (dropped > 0) warn(`dropped ${dropped} day(s) with no usable high and low`);
  if (time.length > 0 && days.length === 0) return null;
  return days.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

export class OpenMeteoDailyTemperatureService implements DailyTemperatureService {
  async getDailyTemperatures(
    lat: number,
    lon: number,
    range: DailyTemperatureRange,
  ): Promise<DailyTemperature[] | null> {
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
      warn('skip: no finite coordinate');
      return null;
    }
    const pastDays = clampDays(range.pastDays, MAX_PAST_DAYS);
    const forecastDays = clampDays(range.forecastDays, MAX_FORECAST_DAYS);
    if (pastDays === 0 && forecastDays === 0) return [];

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      // Expo inlines this literal at build time; reading it per call lets tests set it.
      const { base, keyParam } = openMeteoEndpoint(process.env.EXPO_PUBLIC_OPEN_METEO_API_KEY);
      if (keyParam === '' && !warnedFree) {
        warnedFree = true;
        warn('no EXPO_PUBLIC_OPEN_METEO_API_KEY set: using the free, non-commercial host');
      }
      // timezone=auto: days are the lawn's local calendar days, not GMT ones.
      const url =
        `${base}?latitude=${coarseCoordinate(lat)}&longitude=${coarseCoordinate(lon)}` +
        '&daily=temperature_2m_max,temperature_2m_min,precipitation_sum' +
        '&temperature_unit=fahrenheit&precipitation_unit=inch' +
        `&timezone=auto&past_days=${pastDays}&forecast_days=${forecastDays}${keyParam}`;
      const res = await fetch(url, { signal: controller.signal });
      if (!res.ok) {
        // 400/401 on the paid host usually means a bad or lapsed key.
        warn(`skip: non-200 response (${res.status})${keyParam ? ' from the paid host' : ''}`);
        return null;
      }
      const parsed = parseDailyTemperatures(await res.json());
      if (!parsed) warn('skip: malformed response body');
      return parsed;
    } catch (error) {
      const e = error as { name?: string; message?: string } | null;
      if (e?.name === 'AbortError') warn(`skip: timed out after ${TIMEOUT_MS}ms`);
      else warn(`skip: request failed - ${e?.name ?? 'Error'}: ${e?.message ?? String(error)}`);
      return null;
    } finally {
      clearTimeout(timer);
    }
  }
}

/** Wired singleton: the app's DailyTemperatureService binding. */
export const dailyTemperatureService: DailyTemperatureService =
  new OpenMeteoDailyTemperatureService();
