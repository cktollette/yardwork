import type {
  DailyTemperature,
  DailyTemperatureRange,
  DailyTemperatureService,
} from './DailyTemperatureService';
import { coarseCoordinate } from './coarseCoordinate';
import dailyEndpoint from './dailyEndpoint.json';

/**
 * Open-Meteo-backed DailyTemperatureService, through Klippa's own endpoint.
 *
 * Requests go to `getklippa.com/api/weather/daily` (functions/api/weather/daily.js),
 * which holds the paid key and asks Open-Meteo. Nothing in the app may hold that
 * key or call Open-Meteo directly, in any build and on any failure: anything
 * inlined here ships to every phone. The endpoint returns Open-Meteo's own
 * `daily` block, and this is the only place its shape appears. Every failure
 * collapses to `null`, and the coordinate is rounded to about 1 km before it
 * is sent, as for current weather (#94).
 */

/** Public, not a secret. In a JSON file so app.config.js can check it at build time. */
export const DAILY_WEATHER_ENDPOINT: string = dailyEndpoint.url;

/** Open-Meteo's limits for the forecast endpoint. */
export const MAX_PAST_DAYS = 92;
export const MAX_FORECAST_DAYS = 16;

/** Abort the request if the endpoint hasn't answered within this budget. */
const TIMEOUT_MS = 5000;

const DAY = /^\d{4}-\d{2}-\d{2}$/;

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
      // Units, variables and the lawn's own time zone are fixed by the endpoint.
      const url =
        `${DAILY_WEATHER_ENDPOINT}?latitude=${coarseCoordinate(lat)}` +
        `&longitude=${coarseCoordinate(lon)}&past_days=${pastDays}&forecast_days=${forecastDays}`;
      const res = await fetch(url, { signal: controller.signal });
      if (!res.ok) {
        warn(`skip: non-200 response (${res.status})`);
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
