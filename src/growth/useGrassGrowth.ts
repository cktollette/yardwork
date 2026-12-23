import { useCallback, useEffect, useRef, useState } from 'react';
import type { Zone } from '../mow/models';
import { dailyTemperatureService } from '../weather';
import { resolveLawnCoordinate } from '../weather/lawnCoordinate';
import {
  addDays,
  localDayKey,
  MAX_FORECAST_DAYS_AHEAD,
  MAX_PAST_DAYS,
  neededPastDays,
  type GrowthMow,
} from './growth';
import {
  isGrowthCacheFresh,
  loadGrowthCache,
  saveGrowthCache,
  type GrowthCache,
} from './growthCache';

/** Where the weather for the Home card stands. */
export type GrassGrowthWeather =
  /** Nothing yet: the cache is being read or the first fetch is running. */
  | { phase: 'loading' }
  /** No lawn coordinate and no granted location. */
  | { phase: 'noCoordinate' }
  /** Days to compute from; `failed` when they are the cache after a failed fetch. */
  | { phase: 'ready'; cache: GrowthCache; failed: boolean }
  /** The fetch failed with nothing cached. */
  | { phase: 'failed' };

/**
 * The weather behind Home's grass growth card. When `active`, reads the cache
 * and fetches when it is older than 6 hours or from another local day, from
 * the day after the oldest mow the model reads through 15 days ahead. A failed
 * fetch keeps the cache (and says so); `retry` fetches again.
 */
export function useGrassGrowth(
  active: boolean,
  zones: readonly Zone[],
  mows: readonly GrowthMow[],
  /** A new value (Home's fresh read on each focus) re-checks the cache. */
  refreshToken?: unknown,
  /**
   * Ask for the full 92 days instead of what the growth card needs: while a
   * Monthly Yard Report exists, so its month and the 8 weeks before its end
   * are covered (yard-report.md section 2). Same request and cache.
   */
  fullHistory = false,
): { weather: GrassGrowthWeather; retry: () => void } {
  const [weather, setWeather] = useState<GrassGrowthWeather>({ phase: 'loading' });
  const [attempt, setAttempt] = useState(0);
  // Set by Try again and cleared by the load it starts: one forced fetch, so
  // later visits go back to the 6-hour cache rule.
  const forceRef = useRef(false);
  // The latest inputs, read when a load runs, so a new array each render does
  // not refetch; the load reruns on activation, a retry, or a new mow count.
  const inputs = useRef({ zones, mows });
  inputs.current = { zones, mows };
  const pastDays = fullHistory ? MAX_PAST_DAYS : neededPastDays(mows, Date.now());

  useEffect(() => {
    if (!active) return;
    let live = true;
    (async () => {
      const now = Date.now();
      const force = forceRef.current;
      forceRef.current = false;
      const cache = await loadGrowthCache();
      if (!live) return;
      // Fresh means recent AND reaching back as far as the log now needs (a
      // deleted newest mow can move the last mow before the cached days).
      const oldest = cache?.days.reduce<string | undefined>(
        (min, d) => (min === undefined || d.date < min ? d.date : min),
        undefined,
      );
      const covers =
        oldest !== undefined && oldest <= addDays(localDayKey(now), -pastDays);
      if (cache && covers && isGrowthCacheFresh(cache.fetchedAt, now) && !force) {
        setWeather({ phase: 'ready', cache, failed: false });
        return;
      }
      // Show what is cached (or a loading card) while the fetch runs.
      setWeather(cache ? { phase: 'ready', cache, failed: false } : { phase: 'loading' });
      const coordinate = await resolveLawnCoordinate(inputs.current.zones as Zone[]).catch(
        (e: unknown) => {
          if (__DEV__) console.warn(`[growth] could not resolve a coordinate: ${String(e)}`);
          return null;
        },
      );
      if (!live) return;
      if (coordinate === null) {
        setWeather({ phase: 'noCoordinate' });
        return;
      }
      const days = await dailyTemperatureService.getDailyTemperatures(
        coordinate.lat,
        coordinate.lon,
        // forecast_days counts today, so 16 reaches 15 days ahead.
        { pastDays, forecastDays: MAX_FORECAST_DAYS_AHEAD + 1 },
      );
      if (!live) return;
      if (days === null) {
        setWeather(cache ? { phase: 'ready', cache, failed: true } : { phase: 'failed' });
        return;
      }
      const fresh = { fetchedAt: Date.now(), days };
      setWeather({ phase: 'ready', cache: fresh, failed: false });
      void saveGrowthCache(fresh);
    })();
    return () => {
      live = false;
    };
  }, [active, attempt, pastDays, refreshToken]);

  const retry = useCallback(() => {
    forceRef.current = true;
    setAttempt((n) => n + 1);
  }, []);
  return { weather, retry };
}
