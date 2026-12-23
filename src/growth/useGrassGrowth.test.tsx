import { act, create } from 'react-test-renderer';
import type { Zone } from '../mow/models';
import { useGrassGrowth, type GrassGrowthWeather } from './useGrassGrowth';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('./growthCache', () => ({
  ...jest.requireActual('./growthCache'),
  loadGrowthCache: jest.fn(),
  saveGrowthCache: jest.fn(async () => undefined),
}));
jest.mock('../weather/lawnCoordinate', () => ({ resolveLawnCoordinate: jest.fn() }));
jest.mock('../weather', () => ({ dailyTemperatureService: { getDailyTemperatures: jest.fn() } }));

// eslint-disable-next-line @typescript-eslint/no-var-requires
const cache = require('./growthCache');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { resolveLawnCoordinate } = require('../weather/lawnCoordinate');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { dailyTemperatureService } = require('../weather');

const NOW = new Date(2026, 11, 15, 12, 0).getTime();
const DAYS = [{ date: '2026-12-15', highF: 60, lowF: 40 }];
const NEW_DAYS = [{ date: '2026-12-15', highF: 70, lowF: 50 }];
const ZONES = [] as Zone[];
const MOWS = [{ startedAt: NOW - 3 * 86_400_000 }];

let latest!: { weather: GrassGrowthWeather; retry: () => void };
function Harness({ active, token = 0, full = false }: { active: boolean; token?: number; full?: boolean }) {
  latest = useGrassGrowth(active, ZONES, MOWS, token, full);
  return null;
}
async function mount(active = true) {
  let tree!: ReturnType<typeof create>;
  await act(async () => {
    tree = create(<Harness active={active} />);
  });
  return tree;
}
/** A cache from an hour ago that reaches back far enough (6 days for one mow). */
const FRESH = {
  fetchedAt: NOW - 3600_000,
  days: [{ date: '2026-12-09', highF: 60, lowF: 40 }, ...DAYS],
};

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Date, 'now').mockReturnValue(NOW);
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  cache.loadGrowthCache.mockResolvedValue(null);
  resolveLawnCoordinate.mockResolvedValue({ lat: 33.1, lon: -96.8 });
  dailyTemperatureService.getDailyTemperatures.mockResolvedValue(NEW_DAYS);
});
afterEach(() => jest.restoreAllMocks());

describe('useGrassGrowth', () => {
  it('does nothing while inactive', async () => {
    await mount(false);
    expect(latest.weather).toEqual({ phase: 'loading' });
    expect(cache.loadGrowthCache).not.toHaveBeenCalled();
    expect(dailyTemperatureService.getDailyTemperatures).not.toHaveBeenCalled();
  });

  it('uses a fresh cache without a request', async () => {
    cache.loadGrowthCache.mockResolvedValue(FRESH);
    await mount();
    expect(latest.weather).toEqual({ phase: 'ready', cache: FRESH, failed: false });
    expect(dailyTemperatureService.getDailyTemperatures).not.toHaveBeenCalled();
  });

  it('refetches a recent cache that does not reach back far enough', async () => {
    cache.loadGrowthCache.mockResolvedValue({ fetchedAt: NOW - 3600_000, days: DAYS });
    await mount();
    expect(dailyTemperatureService.getDailyTemperatures).toHaveBeenCalledTimes(1);
  });

  it('after a Try again, later visits go back to the cache rule', async () => {
    cache.loadGrowthCache.mockResolvedValue(FRESH);
    let tree!: ReturnType<typeof create>;
    await act(async () => {
      tree = create(<Harness active token={1} />);
    });
    await act(async () => latest.retry());
    expect(dailyTemperatureService.getDailyTemperatures).toHaveBeenCalledTimes(1);
    // A new visit (Home's fresh read) with a fresh cache: no request.
    await act(async () => tree.update(<Harness active token={2} />));
    expect(dailyTemperatureService.getDailyTemperatures).toHaveBeenCalledTimes(1);
  });

  it('shows loading again while Try again runs with nothing cached', async () => {
    dailyTemperatureService.getDailyTemperatures.mockResolvedValueOnce(null);
    await mount();
    let finish!: (v: unknown) => void;
    dailyTemperatureService.getDailyTemperatures.mockReturnValueOnce(
      new Promise((r) => (finish = r)),
    );
    await act(async () => latest.retry());
    expect(latest.weather).toEqual({ phase: 'loading' });
    await act(async () => finish(NEW_DAYS));
    expect(latest.weather).toMatchObject({ phase: 'ready' });
  });

  it('drops an answer that arrives after the card was deactivated', async () => {
    let finish!: (v: unknown) => void;
    dailyTemperatureService.getDailyTemperatures.mockReturnValueOnce(
      new Promise((r) => (finish = r)),
    );
    let tree!: ReturnType<typeof create>;
    await act(async () => {
      tree = create(<Harness active />);
    });
    await act(async () => tree.update(<Harness active={false} />));
    await act(async () => finish(NEW_DAYS));
    expect(cache.saveGrowthCache).not.toHaveBeenCalled();
  });

  it('refetches a cache over 6 hours old, asks 15 days ahead, and stores the answer', async () => {
    cache.loadGrowthCache.mockResolvedValue({ fetchedAt: NOW - 7 * 3600_000, days: DAYS });
    await mount();
    expect(dailyTemperatureService.getDailyTemperatures).toHaveBeenCalledWith(33.1, -96.8, {
      pastDays: 6,
      forecastDays: 16,
    });
    expect(latest.weather).toEqual({
      phase: 'ready',
      cache: { fetchedAt: NOW, days: NEW_DAYS },
      failed: false,
    });
    expect(cache.saveGrowthCache).toHaveBeenCalledWith({ fetchedAt: NOW, days: NEW_DAYS });
  });

  it('keeps the cache and says so when the fetch fails', async () => {
    const stale = { fetchedAt: NOW - 86_400_000, days: DAYS };
    cache.loadGrowthCache.mockResolvedValue(stale);
    dailyTemperatureService.getDailyTemperatures.mockResolvedValue(null);
    await mount();
    expect(latest.weather).toEqual({ phase: 'ready', cache: stale, failed: true });
    expect(cache.saveGrowthCache).not.toHaveBeenCalled();
  });

  it('fails with no cache, and Try again fetches again', async () => {
    dailyTemperatureService.getDailyTemperatures.mockResolvedValueOnce(null);
    await mount();
    expect(latest.weather).toEqual({ phase: 'failed' });
    await act(async () => latest.retry());
    expect(dailyTemperatureService.getDailyTemperatures).toHaveBeenCalledTimes(2);
    expect(latest.weather).toMatchObject({ phase: 'ready', failed: false });
  });

  it('a retry fetches even when the cache is fresh', async () => {
    cache.loadGrowthCache.mockResolvedValue(FRESH);
    await mount();
    await act(async () => latest.retry());
    expect(dailyTemperatureService.getDailyTemperatures).toHaveBeenCalledTimes(1);
  });

  it('asks for the full 92 days while a Yard Report exists, and a short cache refetches', async () => {
    cache.loadGrowthCache.mockResolvedValue(FRESH);
    await act(async () => {
      create(<Harness active full />);
    });
    expect(dailyTemperatureService.getDailyTemperatures).toHaveBeenCalledWith(33.1, -96.8, {
      pastDays: 92,
      forecastDays: 16,
    });
  });

  it('reports no coordinate without a request', async () => {
    resolveLawnCoordinate.mockResolvedValue(null);
    await mount();
    expect(latest.weather).toEqual({ phase: 'noCoordinate' });
    expect(dailyTemperatureService.getDailyTemperatures).not.toHaveBeenCalled();
  });
});
