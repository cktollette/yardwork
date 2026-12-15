import type { DailyTemperature } from '../weather/DailyTemperatureService';
import {
  addDays,
  computeGrowth,
  daysBetween,
  growthPotential,
  lawnGrassClass,
  localDayKey,
  neededPastDays,
  type GrowthMow,
} from './growth';

// Jest runs in America/Chicago (globalSetup). Noon local, mid-July.
const NOW = new Date(2026, 6, 15, 12, 0, 0).getTime();
const TODAY = '2026-07-15';
const DAY_MS = 86_400_000;

/** A mow `n` days before today, at 9 AM local. */
function mowDaysAgo(n: number, extra: Partial<GrowthMow> = {}): GrowthMow {
  const d = new Date(2026, 6, 15 - n, 9, 0, 0);
  return { startedAt: d.getTime(), ...extra };
}

/** Mean F for which a class's growth potential is exactly `gp` (warm side of optimum). */
const F_AT_OPT = { cool: 68, warm: 87.8 };

/** Every day from `from` days back through `ahead` days ahead at one mean temperature. */
function flatDays(meanF: number, from = 92, ahead = 15): DailyTemperature[] {
  const days: DailyTemperature[] = [];
  for (let n = -from; n <= ahead; n++) {
    days.push({ date: addDays(TODAY, n), highF: meanF + 10, lowF: meanF - 10 });
  }
  return days;
}

const COOL_LAWN = [{ areaSqFt: 5000, grassType: 'Fescue' }];

describe('growthPotential', () => {
  it('is 1 at the optimum and falls symmetrically on both sides', () => {
    expect(growthPotential(78, 58, 'cool')).toBeCloseTo(1, 10); // mean 68 F = 20 C
    expect(growthPotential(97.8, 77.8, 'warm')).toBeCloseTo(1, 10); // mean 87.8 F = 31 C
    // 5.5 C either side of 20 C (one variance) gives exp(-0.5) for cool-season.
    const below = growthPotential(68 - 9.9 + 5, 68 - 9.9 - 5, 'cool');
    const above = growthPotential(68 + 9.9 + 5, 68 + 9.9 - 5, 'cool');
    expect(below).toBeCloseTo(Math.exp(-0.5), 6);
    expect(above).toBeCloseTo(below, 10);
  });

  it('stalls cool-season grass in heat that warm-season grass loves', () => {
    expect(growthPotential(100, 80, 'cool')).toBeLessThan(0.3);
    expect(growthPotential(100, 80, 'warm')).toBeGreaterThan(0.9);
  });
});

describe('lawnGrassClass', () => {
  it('takes the largest zone with a classed grass type and ignores Other and unset', () => {
    expect(
      lawnGrassClass([
        { areaSqFt: 9000, grassType: 'Other' },
        { areaSqFt: 8000 },
        { areaSqFt: 3000, grassType: 'Bermuda' },
        { areaSqFt: 1000, grassType: 'Fescue' },
      ]),
    ).toBe('warm');
    expect(
      lawnGrassClass([
        { areaSqFt: 1000, grassType: 'Zoysia' },
        { areaSqFt: 4000, grassType: 'Kentucky Bluegrass' },
      ]),
    ).toBe('cool');
  });

  it('is null with no classed zone', () => {
    expect(lawnGrassClass([])).toBeNull();
    expect(lawnGrassClass([{ areaSqFt: 5000, grassType: 'Other' }, { areaSqFt: 10 }])).toBeNull();
  });
});

describe('day keys', () => {
  it('uses the local day and steps across months and years', () => {
    expect(localDayKey(NOW)).toBe(TODAY);
    expect(localDayKey(new Date(2026, 6, 15, 23, 59).getTime())).toBe(TODAY);
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(daysBetween('2026-07-10', TODAY)).toBe(5);
    // DST start (Mar 8, 2026) does not shift a day count.
    expect(daysBetween('2026-03-07', '2026-03-09')).toBe(2);
  });
});

describe('computeGrowth', () => {
  it('gates with no classed grass type, and with no mows', () => {
    const days = flatDays(F_AT_OPT.cool);
    expect(computeGrowth({ days, zones: [], mows: [mowDaysAgo(3)], now: NOW })).toEqual({
      kind: 'noGrassType',
    });
    expect(computeGrowth({ days, zones: COOL_LAWN, mows: [], now: NOW })).toEqual({
      kind: 'noMows',
    });
  });

  it('counts growing days from the day after the last mow through today', () => {
    const result = computeGrowth({
      days: flatDays(F_AT_OPT.cool),
      zones: COOL_LAWN,
      mows: [mowDaysAgo(5)],
      now: NOW,
    });
    expect(result).toMatchObject({ kind: 'ready', lastMowDay: '2026-07-10', grassClass: 'cool' });
    if (result.kind !== 'ready') throw new Error('not ready');
    expect(result.growingDays).toBeCloseTo(5, 10); // Jul 11 to Jul 15, ideal weather
  });

  it('a mow today has grown nothing yet', () => {
    const result = computeGrowth({
      days: flatDays(F_AT_OPT.cool),
      zones: COOL_LAWN,
      mows: [mowDaysAgo(0)],
      now: NOW,
    });
    expect(result).toMatchObject({ kind: 'ready', growingDays: 0 });
  });

  it('leaf cleanups and pre-emergents do not reset the count', () => {
    const result = computeGrowth({
      days: flatDays(F_AT_OPT.cool),
      zones: COOL_LAWN,
      mows: [
        mowDaysAgo(1, { job: 'leaf_cleanup' }),
        mowDaysAgo(2, { job: 'pre_emergent' }),
        mowDaysAgo(4),
      ],
      now: NOW,
    });
    expect(result).toMatchObject({ kind: 'ready', lastMowDay: '2026-07-11' });
  });

  it('is noData when a day since the last mow is missing', () => {
    const days = flatDays(F_AT_OPT.cool).filter((d) => d.date !== '2026-07-13');
    expect(
      computeGrowth({ days, zones: COOL_LAWN, mows: [mowDaysAgo(5)], now: NOW }),
    ).toEqual({ kind: 'noData' });
  });

  describe('your usual', () => {
    it('is the median of the newest qualifying intervals, needing 3', () => {
      // Mows 3 days apart in ideal weather: every interval is 3.0 growing days.
      const learning = computeGrowth({
        days: flatDays(F_AT_OPT.cool),
        zones: COOL_LAWN,
        mows: [mowDaysAgo(1), mowDaysAgo(4), mowDaysAgo(7)],
        now: NOW,
      });
      expect(learning).toMatchObject({ qualifyingIntervals: 2, usual: null, due: null });

      const ready = computeGrowth({
        days: flatDays(F_AT_OPT.cool),
        zones: COOL_LAWN,
        mows: [mowDaysAgo(1), mowDaysAgo(4), mowDaysAgo(8), mowDaysAgo(13)],
        now: NOW,
      });
      // Intervals 3, 4, 5 growing days: median 4.
      expect(ready).toMatchObject({ qualifyingIntervals: 3, usual: 4 });
    });

    it('drops intervals under 2 days, over 21 days, or under 1.0 growing day', () => {
      const days = flatDays(F_AT_OPT.cool).map((d) =>
        // A cold snap (no growth) from 40 to 30 days ago.
        d.date >= addDays(TODAY, -40) && d.date <= addDays(TODAY, -30)
          ? { ...d, highF: 10, lowF: -10 }
          : d,
      );
      const result = computeGrowth({
        days,
        zones: COOL_LAWN,
        mows: [
          mowDaysAgo(2), // 2..3: 1 day gap, a redo: dropped
          mowDaysAgo(3), // 3..6: 3.0, kept
          mowDaysAgo(6), // 6..30: 24 days, a vacation: dropped
          mowDaysAgo(30), // 30..33: inside the cold snap, dormant: dropped
          mowDaysAgo(33),
        ],
        now: NOW,
      });
      expect(result).toMatchObject({ qualifyingIntervals: 1, usual: null });
    });

    it('reads only the newest 5 intervals', () => {
      // Six intervals of 3 days, then one of 6 days that would drag the median.
      const mows = [0, 3, 6, 9, 12, 15, 21].map((n) => mowDaysAgo(n + 1));
      const result = computeGrowth({ days: flatDays(F_AT_OPT.cool), zones: COOL_LAWN, mows, now: NOW });
      expect(result).toMatchObject({ qualifyingIntervals: 5, usual: 3 });
    });

    it('drops an interval older than the weather the service returns', () => {
      const result = computeGrowth({
        days: flatDays(F_AT_OPT.cool, 20),
        zones: COOL_LAWN,
        mows: [mowDaysAgo(1), mowDaysAgo(5), mowDaysAgo(10), mowDaysAgo(15), mowDaysAgo(25)],
        now: NOW,
      });
      // 15..25 needs days 24 to 15 back; only 20 back exist.
      expect(result).toMatchObject({ qualifyingIntervals: 3 });
    });
  });

  describe('the due walk', () => {
    // Usual of 4.0 from mows 4 days apart in ideal weather.
    const history = [mowDaysAgo(9), mowDaysAgo(13), mowDaysAgo(17)];

    it('returns a future day when the forecast reaches the usual', () => {
      const result = computeGrowth({
        days: flatDays(F_AT_OPT.cool),
        zones: COOL_LAWN,
        mows: [mowDaysAgo(2), mowDaysAgo(5), ...history],
        now: NOW,
      });
      // Intervals: 3, 4, 4, 4 -> usual 4. Today 2.0 grown; 2 more days.
      expect(result).toMatchObject({ usual: 4, due: { kind: 'on', date: '2026-07-17' } });
    });

    it('is due today when today crosses the usual', () => {
      const result = computeGrowth({
        days: flatDays(F_AT_OPT.cool),
        zones: COOL_LAWN,
        mows: [mowDaysAgo(4), mowDaysAgo(5), ...history],
        now: NOW,
      });
      expect(result).toMatchObject({ growingDays: 4, due: { kind: 'today' } });
    });

    it('is due now, with how far past, once the usual was crossed before today', () => {
      const result = computeGrowth({
        days: flatDays(F_AT_OPT.cool),
        zones: COOL_LAWN,
        mows: [mowDaysAgo(6), ...history],
        now: NOW,
      });
      if (result.kind !== 'ready') throw new Error('not ready');
      expect(result.due?.kind).toBe('now');
      expect(result.due?.kind === 'now' && result.due.pastBy).toBeCloseTo(2, 10);
    });

    it('is beyond the forecast when 15 days ahead do not reach it', () => {
      // History grew in ideal weather; now it is cool (GP about 0.3 a day).
      const days = flatDays(F_AT_OPT.cool).map((d) =>
        d.date > addDays(TODAY, -3) ? { ...d, highF: 59, lowF: 39 } : d,
      );
      const result = computeGrowth({
        days,
        zones: COOL_LAWN,
        mows: [mowDaysAgo(2), mowDaysAgo(9), mowDaysAgo(16), mowDaysAgo(23)],
        now: NOW,
      });
      expect(result).toMatchObject({ usual: 7, dormant: false, due: { kind: 'beyond' } });
    });
  });

  it('is dormant under 0.7 growing days in the last 7, with no due line', () => {
    const days = flatDays(F_AT_OPT.cool).map((d) =>
      d.date > addDays(TODAY, -7) ? { ...d, highF: 30, lowF: 10 } : d,
    );
    const result = computeGrowth({
      days,
      zones: COOL_LAWN,
      mows: [mowDaysAgo(8), mowDaysAgo(11), mowDaysAgo(14), mowDaysAgo(17)],
      now: NOW,
    });
    expect(result).toMatchObject({ kind: 'ready', dormant: true, usual: 3, due: null });
    if (result.kind !== 'ready') throw new Error('not ready');
    // The count still shows: the measurement is true either way.
    expect(result.growingDays).toBeGreaterThan(0.9);
  });
});

describe('neededPastDays', () => {
  it('reaches back to the day after the 6th newest mow, capped at 92', () => {
    expect(neededPastDays([], NOW)).toBe(0);
    expect(neededPastDays([mowDaysAgo(5)], NOW)).toBe(4);
    const mows = [1, 4, 8, 13, 20, 30, 50].map((n) => mowDaysAgo(n));
    expect(neededPastDays(mows, NOW)).toBe(29); // 6th newest is 30 days back
    expect(neededPastDays([mowDaysAgo(200)], NOW)).toBe(92);
    // Leaf cleanups are not mows.
    expect(neededPastDays([mowDaysAgo(3, { job: 'leaf_cleanup' }), mowDaysAgo(9)], NOW)).toBe(8);
  });

  it('ignores the time of day', () => {
    expect(neededPastDays([{ startedAt: NOW - 2 * DAY_MS }], NOW)).toBe(1);
  });
});
