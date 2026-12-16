import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  GROWTH_CACHE_KEY,
  isGrowthCacheFresh,
  loadGrowthCache,
  saveGrowthCache,
} from './growthCache';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const DAY = { date: '2026-12-14', highF: 61, lowF: 40 };

beforeEach(async () => {
  await AsyncStorage.clear();
  jest.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

describe('growth cache', () => {
  it('round-trips under a versioned envelope', async () => {
    await saveGrowthCache({ fetchedAt: 1000, days: [DAY] });
    expect(JSON.parse((await AsyncStorage.getItem(GROWTH_CACHE_KEY)) as string)).toEqual({
      v: 2,
      fetchedAt: 1000,
      days: [DAY],
    });
    expect(await loadGrowthCache()).toEqual({ fetchedAt: 1000, days: [DAY] });
  });

  it('is null with nothing stored, or a malformed blob, and never throws', async () => {
    expect(await loadGrowthCache()).toBeNull();
    await AsyncStorage.setItem(GROWTH_CACHE_KEY, 'not json');
    expect(await loadGrowthCache()).toBeNull();
    await AsyncStorage.setItem(GROWTH_CACHE_KEY, JSON.stringify({ v: 1, days: [] }));
    expect(await loadGrowthCache()).toBeNull();
    expect(console.warn).toHaveBeenCalled();
  });

  it('drops a malformed day and keeps the rest', async () => {
    await AsyncStorage.setItem(
      GROWTH_CACHE_KEY,
      JSON.stringify({
        v: 1,
        fetchedAt: 5,
        days: [DAY, { date: 'Dec 13', highF: 1, lowF: 0 }, { date: '2026-12-12', highF: 'x', lowF: 0 }, null],
      }),
    );
    expect(await loadGrowthCache()).toEqual({ fetchedAt: 5, days: [DAY] });
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining('dropped 3'));
  });

  it('a failed read or write is dev-logged, not thrown', async () => {
    jest.spyOn(AsyncStorage, 'getItem').mockRejectedValueOnce(new Error('io'));
    expect(await loadGrowthCache()).toBeNull();
    jest.spyOn(AsyncStorage, 'setItem').mockRejectedValueOnce(new Error('full'));
    await expect(saveGrowthCache({ fetchedAt: 1, days: [] })).resolves.toBeUndefined();
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining('write failed'));
  });
});

describe('isGrowthCacheFresh', () => {
  // America/Chicago.
  const morning = new Date(2026, 11, 15, 8, 0).getTime();
  it('is fresh under 6 hours on the same local day', () => {
    expect(isGrowthCacheFresh(morning, morning + 5.9 * 3600_000)).toBe(true);
  });
  it('is stale at 6 hours', () => {
    expect(isGrowthCacheFresh(morning, morning + 6 * 3600_000)).toBe(false);
  });
  it('is stale on a new local day, even an hour later', () => {
    const lateNight = new Date(2026, 11, 15, 23, 30).getTime();
    expect(isGrowthCacheFresh(lateNight, lateNight + 3600_000)).toBe(false);
  });
  it('is stale when fetched in the future (a clock change)', () => {
    expect(isGrowthCacheFresh(morning + 1000, morning)).toBe(false);
  });

  it('keeps rain through a round trip (v2), and a v1 cache reads as days without rain', async () => {
    const wet = { ...DAY, rainIn: 0.3 };
    await saveGrowthCache({ fetchedAt: 1000, days: [wet] });
    expect(await loadGrowthCache()).toEqual({ fetchedAt: 1000, days: [wet] });
    await AsyncStorage.setItem(GROWTH_CACHE_KEY, JSON.stringify({ v: 1, fetchedAt: 5, days: [DAY] }));
    expect(await loadGrowthCache()).toEqual({ fetchedAt: 5, days: [DAY] });
  });

  it('a malformed rainIn drops only the rain', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    await AsyncStorage.setItem(
      GROWTH_CACHE_KEY,
      JSON.stringify({ v: 2, fetchedAt: 5, days: [{ ...DAY, rainIn: -2 }, { ...DAY, date: '2026-12-15', rainIn: 'x' }] }),
    );
    expect((await loadGrowthCache())?.days).toEqual([DAY, { ...DAY, date: '2026-12-15' }]);
  });
});

