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

/** Days whose mean F is chosen per offset from today (n < 0 is past). */
function meanDays(meanAt: (n: number) => number, from = 92, ahead = 15): DailyTemperature[] {
  const days: DailyTemperature[] = [];
  for (let n = -from; n <= ahead; n++) {
    const meanF = meanAt(n);
    days.push({ date: addDays(TODAY, n), highF: meanF + 10, lowF: meanF - 10 });
  }
  return days;
}

/** Cool-season mean F giving a growth potential of `gp` (warm side of the optimum). */
const coolMeanFor = (gp: number) => (20 + 5.5 * Math.sqrt(-2 * Math.log(gp))) * (9 / 5) + 32;
/** A day of no growth at all. */
const FROZEN = -20;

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

  it('is null with no classed zone, and tolerates a malformed stored value', () => {
    expect(lawnGrassClass([])).toBeNull();
    expect(lawnGrassClass([{ areaSqFt: 5000, grassType: 'toString' }])).toBeNull();
    expect(lawnGrassClass([{ areaSqFt: 5000, grassType: 7 as unknown as string }])).toBeNull();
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
    // The mow day is frozen and every other day ideal: counting the mow day
    // instead of today would give 4, not 5.
    const result = computeGrowth({
      days: meanDays((n) => (n === -5 ? FROZEN : F_AT_OPT.cool)),
      zones: COOL_LAWN,
      mows: [mowDaysAgo(5)],
      now: NOW,
    });
    expect(result).toMatchObject({ kind: 'ready', lastMowDay: '2026-07-10', grassClass: 'cool' });
    if (result.kind !== 'ready') throw new Error('not ready');
    expect(result.growingDays).toBeCloseTo(5, 10); // Jul 11 to Jul 15, ideal weather
  });

  it('places a mow on its local day, near midnight too', () => {
    const lateNight = new Date(2026, 6, 12, 23, 45).getTime();
    const justAfter = new Date(2026, 6, 13, 0, 15).getTime();
    const days = flatDays(F_AT_OPT.cool);
    expect(
      computeGrowth({ days, zones: COOL_LAWN, mows: [{ startedAt: lateNight }], now: NOW }),
    ).toMatchObject({ lastMowDay: '2026-07-12' });
    expect(
      computeGrowth({ days, zones: COOL_LAWN, mows: [{ startedAt: justAfter }], now: NOW }),
    ).toMatchObject({ lastMowDay: '2026-07-13' });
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
      // Newest five: 3, 3, 4, 4, 4 (median 4). Four older 2-day intervals would
      // pull the median of all nine down to 3.
      const mows = [1, 4, 7, 11, 15, 19, 21, 23, 25, 27].map((n) => mowDaysAgo(n));
      const result = computeGrowth({ days: flatDays(F_AT_OPT.cool), zones: COOL_LAWN, mows, now: NOW });
      expect(result).toMatchObject({ qualifyingIntervals: 5, usual: 4 });
    });

    it('averages the middle two for an even count', () => {
      // Intervals 2, 3, 4, 5 growing days: median 3.5.
      const mows = [1, 3, 6, 10, 15].map((n) => mowDaysAgo(n));
      const result = computeGrowth({ days: flatDays(F_AT_OPT.cool), zones: COOL_LAWN, mows, now: NOW });
      expect(result).toMatchObject({ qualifyingIntervals: 4, usual: 3.5 });
    });

    it('keeps gaps of exactly 2 and 21 days and drops 22', () => {
      const days = flatDays(F_AT_OPT.cool);
      expect(
        computeGrowth({ days, zones: COOL_LAWN, mows: [1, 3, 24].map((n) => mowDaysAgo(n)), now: NOW }),
      ).toMatchObject({ qualifyingIntervals: 2 });
      expect(
        computeGrowth({ days, zones: COOL_LAWN, mows: [1, 23].map((n) => mowDaysAgo(n)), now: NOW }),
      ).toMatchObject({ qualifyingIntervals: 0 });
    });

    it('keeps an interval just over 1.0 growing day and drops one just under', () => {
      // Two-day intervals: days 1 to 2 back at GP 0.51 (1.02), days 3 to 4 back at 0.49 (0.98).
      const days = meanDays((n) =>
        n >= -2 ? coolMeanFor(0.51) : n >= -4 ? coolMeanFor(0.49) : F_AT_OPT.cool,
      );
      const result = computeGrowth({
        days,
        zones: COOL_LAWN,
        mows: [0, 2, 4].map((n) => mowDaysAgo(n)),
        now: NOW,
      });
      expect(result).toMatchObject({ qualifyingIntervals: 1 });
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
      // History grew in ideal weather; now it is cool (GP about 0.16 a day).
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

    // Usual 1.1: two-day intervals at GP 0.55. Mowed today; the forecast is
    // frozen except where noted, and runs 20 days so the 15-day limit is what stops.
    const smallUsual = [0, 2, 4, 6].map((n) => mowDaysAgo(n));
    const forecast = (special: Record<number, number>) =>
      meanDays(
        (n) => (n <= 0 ? coolMeanFor(0.55) : n in special ? special[n] : FROZEN),
        92,
        20,
      );

    it('walks exactly 15 days ahead and no further', () => {
      const onDay15 = computeGrowth({
        days: forecast({ 14: coolMeanFor(0.55), 15: F_AT_OPT.cool }),
        zones: COOL_LAWN,
        mows: smallUsual,
        now: NOW,
      });
      expect(onDay15).toMatchObject({ due: { kind: 'on', date: addDays(TODAY, 15) } });
      if (onDay15.kind === 'ready') expect(onDay15.usual).toBeCloseTo(1.1, 6);

      const onDay16 = computeGrowth({
        days: forecast({ 15: coolMeanFor(0.55), 16: F_AT_OPT.cool }),
        zones: COOL_LAWN,
        mows: smallUsual,
        now: NOW,
      });
      expect(onDay16).toMatchObject({ due: { kind: 'beyond' } });
    });

    it('gives no due line when the forecast stops short without reaching the usual', () => {
      const result = computeGrowth({
        days: forecast({}).filter((d) => d.date <= addDays(TODAY, 5)),
        zones: COOL_LAWN,
        mows: smallUsual,
        now: NOW,
      });
      expect(result).toMatchObject({ kind: 'ready', due: null });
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

describe('dormant threshold and window', () => {
  // The last 7 days are frozen except 6 days back; 7 days back is ideal and
  // outside the window.
  const days = (gp: number) =>
    meanDays((n) => (n === -6 ? coolMeanFor(gp) : n === -7 ? F_AT_OPT.cool : n > -7 ? FROZEN : F_AT_OPT.cool));

  it('is dormant just under 0.7 and not just over', () => {
    const mows = [mowDaysAgo(8)];
    expect(computeGrowth({ days: days(0.69), zones: COOL_LAWN, mows, now: NOW })).toMatchObject({
      dormant: true,
    });
    expect(computeGrowth({ days: days(0.71), zones: COOL_LAWN, mows, now: NOW })).toMatchObject({
      dormant: false,
    });
  });

  it('a first mow yesterday still gets the dormant line from the fetched range', () => {
    const mows = [mowDaysAgo(1)];
    const pastDays = neededPastDays(mows, NOW);
    expect(pastDays).toBe(6);
    const result = computeGrowth({
      days: meanDays(() => FROZEN, pastDays),
      zones: COOL_LAWN,
      mows,
      now: NOW,
    });
    expect(result).toMatchObject({ kind: 'ready', dormant: true });
  });
});

describe('neededPastDays', () => {
  it('reaches back to the day after the 6th newest mow, at least 6 days, capped at 92', () => {
    expect(neededPastDays([], NOW)).toBe(6);
    expect(neededPastDays([mowDaysAgo(5)], NOW)).toBe(6);
    expect(neededPastDays([mowDaysAgo(12)], NOW)).toBe(11);
    const mows = [1, 4, 8, 13, 20, 30, 50].map((n) => mowDaysAgo(n));
    expect(neededPastDays(mows, NOW)).toBe(29); // 6th newest is 30 days back
    expect(neededPastDays([mowDaysAgo(200)], NOW)).toBe(92);
    // Leaf cleanups are not mows.
    expect(neededPastDays([mowDaysAgo(3, { job: 'leaf_cleanup' }), mowDaysAgo(9)], NOW)).toBe(8);
  });

  it('ignores the time of day', () => {
    const late = new Date(2026, 6, 5, 23, 45).getTime();
    const early = new Date(2026, 6, 5, 0, 15).getTime();
    expect(neededPastDays([{ startedAt: late }], NOW)).toBe(9);
    expect(neededPastDays([{ startedAt: early }], NOW)).toBe(9);
    expect(neededPastDays([{ startedAt: NOW - 10 * DAY_MS }], NOW)).toBe(9);
  });
});

describe('computeGrowth - the daily series for the curve (D-131)', () => {
  const run = (days: DailyTemperature[], mows: GrowthMow[]) =>
    computeGrowth({ days, zones: COOL_LAWN, mows, now: NOW });

  it('runs from 0 on the last mow to today, ending at growingDays, then the forecast to due', () => {
    const r = run(flatDays(F_AT_OPT.cool), [2, 6, 10, 14].map((n) => mowDaysAgo(n)));
    if (r.kind !== 'ready') throw new Error(r.kind);
    expect(r.series).toEqual([0, 1, 2]);
    expect(r.series.at(-1)).toBe(r.growingDays);
    expect(r.due).toEqual({ kind: 'on', date: '2026-07-17' });
    expect(r.forecast).toEqual([3, 4]);
  });

  it('mowed today: one point, no forecast past due', () => {
    const r = run(flatDays(F_AT_OPT.cool), [0, 4, 8, 12].map((n) => mowDaysAgo(n)));
    if (r.kind !== 'ready') throw new Error(r.kind);
    expect(r.series).toEqual([0]);
    expect(r.forecast).toHaveLength(4);
  });

  it('due now keeps no forecast; dormant keeps no forecast', () => {
    const now = run(flatDays(F_AT_OPT.cool), [6, 10, 14, 18].map((n) => mowDaysAgo(n)));
    if (now.kind !== 'ready') throw new Error(now.kind);
    expect(now.due).toMatchObject({ kind: 'now' });
    expect(now.series).toHaveLength(7);
    expect(now.forecast).toEqual([]);
    const cold = run(flatDays(FROZEN), [3, 7, 11].map((n) => mowDaysAgo(n)));
    if (cold.kind !== 'ready') throw new Error(cold.kind);
    expect(cold.forecast).toEqual([]);
  });

  it('a mow older than the weather starts the series the day before the oldest day', () => {
    const r = run(flatDays(F_AT_OPT.cool, 10), [mowDaysAgo(120)]);
    if (r.kind !== 'ready') throw new Error(r.kind);
    expect(r.countingSince).toBe(addDays(TODAY, -10));
    expect(r.series).toHaveLength(12);
    expect(r.series.at(-1)).toBe(r.growingDays);
  });

  it('a forecast that runs out before the usual leaves no forecast', () => {
    const r = run(flatDays(F_AT_OPT.cool, 92, 1), [1, 5, 9, 13].map((n) => mowDaysAgo(n)));
    if (r.kind !== 'ready') throw new Error(r.kind);
    expect(r.due).toBeNull();
    expect(r.forecast).toEqual([]);
  });
});
