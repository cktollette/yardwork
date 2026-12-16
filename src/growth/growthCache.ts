import AsyncStorage from '@react-native-async-storage/async-storage';
import type { DailyTemperature } from '../weather/DailyTemperatureService';
import { localDayKey } from './growth';

/**
 * The grass growth weather cache (docs/design/grass-growth.md, section 4): the
 * DailyTemperatureService days as returned, with when they were fetched, so
 * Home can show the card without a request on every visit and keep showing it
 * when a fetch fails. Versioned envelope `{ v, fetchedAt, days }`. v2 (Smart
 * checklists, D-117) adds an optional `rainIn` per day, additively: a v1 cache
 * reads as days without rain until the next fetch replaces it. Reads are tolerant (a malformed day is dropped and dev-logged, a malformed blob
 * reads as no cache) and never throw.
 */
export const GROWTH_CACHE_KEY = '@yardwork/growth/daily';
export const GROWTH_CACHE_VERSION = 2;
/** Refetch after this long, or on a new local day, whichever comes first. */
export const GROWTH_CACHE_MAX_AGE_MS = 6 * 60 * 60 * 1000;

export interface GrowthCache {
  fetchedAt: number;
  days: DailyTemperature[];
}

function devLog(message: string): void {
  if (__DEV__) console.warn(`[growth] ${message}`);
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;

function isDay(value: unknown): value is DailyTemperature {
  if (typeof value !== 'object' || value === null) return false;
  const d = value as Record<string, unknown>;
  return (
    typeof d.date === 'string' &&
    DAY.test(d.date) &&
    typeof d.highF === 'number' &&
    Number.isFinite(d.highF) &&
    typeof d.lowF === 'number' &&
    Number.isFinite(d.lowF) &&
    d.highF >= d.lowF
  );
}

/** A day with a malformed `rainIn` keeps its temperatures and loses only the rain. */
function withValidRain(day: DailyTemperature): DailyTemperature {
  if (day.rainIn === undefined) return day;
  if (typeof day.rainIn === 'number' && Number.isFinite(day.rainIn) && day.rainIn >= 0) {
    return { date: day.date, highF: day.highF, lowF: day.lowF, rainIn: day.rainIn };
  }
  devLog(`cache: dropped a malformed rainIn on ${day.date}`);
  return { date: day.date, highF: day.highF, lowF: day.lowF };
}

/** The cached days, or null when there is none or it cannot be read. */
export async function loadGrowthCache(): Promise<GrowthCache | null> {
  let raw: string | null;
  try {
    raw = await AsyncStorage.getItem(GROWTH_CACHE_KEY);
  } catch (e) {
    devLog(`cache read failed: ${String(e)}`);
    return null;
  }
  if (raw == null) return null;
  try {
    const parsed = JSON.parse(raw) as { v?: unknown; fetchedAt?: unknown; days?: unknown };
    if (
      parsed === null ||
      typeof parsed !== 'object' ||
      typeof parsed.v !== 'number' ||
      parsed.v < 1 ||
      typeof parsed.fetchedAt !== 'number' ||
      !Number.isFinite(parsed.fetchedAt) ||
      !Array.isArray(parsed.days)
    ) {
      devLog('cache ignored: malformed envelope');
      return null;
    }
    const days = parsed.days.filter(isDay).map(withValidRain);
    if (days.length < parsed.days.length) {
      devLog(`cache: dropped ${parsed.days.length - days.length} malformed day(s)`);
    }
    return { fetchedAt: parsed.fetchedAt, days };
  } catch {
    devLog('cache ignored: unparseable');
    return null;
  }
}

/** Store freshly fetched days. A failed write is dev-logged; the card still shows them. */
export async function saveGrowthCache(cache: GrowthCache): Promise<void> {
  try {
    await AsyncStorage.setItem(
      GROWTH_CACHE_KEY,
      JSON.stringify({ v: GROWTH_CACHE_VERSION, fetchedAt: cache.fetchedAt, days: cache.days }),
    );
  } catch (e) {
    devLog(`cache write failed: ${String(e)}`);
  }
}

/** True while the cache is under 6 hours old and from the same local day. */
export function isGrowthCacheFresh(fetchedAt: number, now: number): boolean {
  return (
    now - fetchedAt >= 0 &&
    now - fetchedAt < GROWTH_CACHE_MAX_AGE_MS &&
    localDayKey(fetchedAt) === localDayKey(now)
  );
}
