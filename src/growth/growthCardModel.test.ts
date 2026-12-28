import type { DailyTemperature } from '../weather/DailyTemperatureService';
import { addDays, type GrowthMow } from './growth';
import { formatDayKey, growthCardModel } from './growthCardModel';
import type { GrassGrowthWeather } from './useGrassGrowth';

// Jest runs in America/Chicago. Wednesday Jul 15 2026, noon.
const NOW = new Date(2026, 6, 15, 12, 0, 0).getTime();
const TODAY = '2026-07-15';
const IDEAL_COOL = 68; // mean F at the cool-season optimum: GP 1
const FROZEN = -20;

function mowDaysAgo(n: number, extra: Partial<GrowthMow> = {}): GrowthMow {
  return { startedAt: new Date(2026, 6, 15 - n, 9, 0, 0).getTime(), ...extra };
}
function days(meanAt: (n: number) => number = () => IDEAL_COOL, ahead = 15): DailyTemperature[] {
  const out: DailyTemperature[] = [];
  for (let n = -92; n <= ahead; n++) {
    const m = meanAt(n);
    out.push({ date: addDays(TODAY, n), highF: m + 10, lowF: m - 10 });
  }
  return out;
}
const ready = (d: DailyTemperature[], failed = false, fetchedAt = NOW): GrassGrowthWeather => ({
  phase: 'ready',
  cache: { fetchedAt, days: d },
  failed,
});
const LAWN = [{ areaSqFt: 5000, grassType: 'Fescue' }];
/** Usual 4.0: mows 4 days apart in ideal weather. */
const HISTORY = [mowDaysAgo(9), mowDaysAgo(13), mowDaysAgo(17)];

function model(weather: GrassGrowthWeather, mows: GrowthMow[], zones = LAWN) {
  return growthCardModel({ weather, zones, mows, now: NOW });
}

describe('growthCardModel - the state table', () => {
  it('Due later: count, partial bar, weekday within 6 days', () => {
    const m = model(ready(days()), [mowDaysAgo(2), mowDaysAgo(5), ...HISTORY]);
    expect(m.since).toBe('since Jul 13');
    expect(m.count).toBe('2.0');
    expect(m.meter).toEqual({ kind: 'bar', fraction: 0.5 });
    // Usual 4 (intervals 3, 4, 4, 4); 2 more days: Friday.
    expect(m.status).toEqual({
      kind: 'text',
      text: 'Due about Fri - you usually mow at 4.0',
      tone: 'secondary',
    });
  });

  it('Due later beyond 6 days reads the date', () => {
    // Slow growth now (GP about 0.5 a day): 3.0 more growing days take about a week.
    const slow = 68 + 9.9 * 1.177; // GP 0.5
    const m = model(
      ready(days((n) => (n > -2 ? slow : IDEAL_COOL))),
      [mowDaysAgo(1), mowDaysAgo(5), ...HISTORY],
    );
    // Usual 4.0 (3.5, 4, 4, 4); 0.5 grown today, 3.5 more at 0.5 a day: 7 days.
    expect(m.status).toMatchObject({ text: 'Due about Jul 22 - you usually mow at 4.0' });
  });

  it('Due today and Due now', () => {
    expect(model(ready(days()), [mowDaysAgo(4), mowDaysAgo(5), ...HISTORY]).status).toEqual({
      kind: 'text',
      text: 'Due today',
      tone: 'primary',
    });
    const past = model(ready(days()), [mowDaysAgo(6), ...HISTORY]);
    expect(past.meter).toEqual({ kind: 'bar', fraction: 1 });
    expect(past.status).toEqual({
      kind: 'text',
      text: 'Due now - 2.0 past your usual',
      tone: 'primary',
    });
  });

  it('Beyond the forecast', () => {
    const m = model(
      ready(days((n) => (n > -1 ? 45 : IDEAL_COOL))),
      [mowDaysAgo(1), mowDaysAgo(8), mowDaysAgo(15), mowDaysAgo(22)],
    );
    expect(m.status).toEqual({ kind: 'text', text: 'Not due for 2+ weeks', tone: 'secondary' });
  });

  it('Learning: the 3 segment gate and how many mows are left', () => {
    const one = model(ready(days()), [mowDaysAgo(1), mowDaysAgo(4)]);
    expect(one.count).toBe('1.0');
    expect(one.meter).toEqual({ kind: 'gate', done: 1 });
    expect(one.status).toMatchObject({ text: 'Log 2 more mows to learn your pace' });
    const two = model(ready(days()), [mowDaysAgo(1), mowDaysAgo(4), mowDaysAgo(7)]);
    expect(two.status).toMatchObject({ text: 'Log 1 more mow to learn your pace' });
  });

  it('Dormant: the count, no bar, the dormant line', () => {
    const m = model(ready(days((n) => (n > -7 ? FROZEN : IDEAL_COOL))), [mowDaysAgo(8), ...HISTORY]);
    expect(m.count).toBe('1.0');
    expect(m.meter).toBeNull();
    expect(m.status).toEqual({
      kind: 'text',
      text: 'Grass is dormant - growth has stalled this week',
      tone: 'secondary',
    });
  });

  it('No grass type, and no lawn at all', () => {
    expect(model(ready(days()), [mowDaysAgo(1)], [{ areaSqFt: 5000, grassType: 'Other' }])).toEqual({
      since: null,
      count: null,
      countMuted: false,
      meter: null,
      status: { kind: 'link', text: 'Set a grass type to see grass growth', to: 'lawn' },
      next: null,
      curve: null,
      dormant: false,
      updated: null,
    });
    expect(model(ready(days()), [mowDaysAgo(1)], []).status).toEqual({
      kind: 'link',
      text: 'Draw your lawn to see grass growth',
      to: 'drawLawn',
    });
  });

  it('No coordinate', () => {
    expect(model({ phase: 'noCoordinate' }, [mowDaysAgo(1)]).status).toEqual({
      kind: 'link',
      text: 'Draw your lawn to see grass growth',
      to: 'drawLawn',
    });
  });

  it('Loading with nothing cached: a muted dash, no line', () => {
    expect(model({ phase: 'loading' }, [mowDaysAgo(1)])).toEqual({
      since: 'since Jul 14',
      count: '--',
      countMuted: true,
      meter: null,
      status: null,
      next: null,
      curve: null,
      dormant: false,
      updated: null,
    });
  });

  it('Fetch failed with a cache: the cached values and when they are from', () => {
    const m = model(
      ready(days(), true, new Date(2026, 6, 14, 18, 0).getTime()),
      [mowDaysAgo(4), mowDaysAgo(5), ...HISTORY],
    );
    expect(m.count).toBe('4.0');
    expect(m.status).toMatchObject({ text: 'Due today - updated Jul 14' });
  });

  it('Fetch failed with a cache and no due line still says when it is from', () => {
    const m = model(
      // The forecast stops after tomorrow, short of the usual: no due line.
      ready(days(undefined, 1), true, new Date(2026, 6, 14, 18, 0).getTime()),
      [mowDaysAgo(1), mowDaysAgo(5), ...HISTORY],
    );
    expect(m.status).toEqual({ kind: 'text', text: 'Updated Jul 14', tone: 'secondary' });
  });

  it('Fetch failed with no cache: the retry line', () => {
    expect(model({ phase: 'failed' }, [mowDaysAgo(1)])).toMatchObject({
      count: null,
      status: { kind: 'retry', text: 'Could not load the weather.' },
    });
  });

  it('a last mow older than the weather counts from the oldest day there is', () => {
    const m = model(ready(days()), [mowDaysAgo(120)]);
    expect(m.since).toBe(`counting since ${formatDayKey(addDays(TODAY, -92))}`);
    expect(m.count).toBe('93.0');
  });

  it('copy is ASCII only', () => {
    const all = JSON.stringify([
      model(ready(days()), [mowDaysAgo(6), ...HISTORY]),
      model(ready(days()), [mowDaysAgo(2), mowDaysAgo(5), ...HISTORY]),
      model({ phase: 'failed' }, [mowDaysAgo(1)]),
    ]);
    expect(/[^\x00-\x7F]/.test(all)).toBe(false);
  });
});

describe('growthCardModel - bold Home layout (D-131)', () => {
  it('Due later: the full weekday, your usual, and the curve to the due day', () => {
    const m = model(ready(days()), [mowDaysAgo(2), mowDaysAgo(5), ...HISTORY]);
    expect(m.next).toEqual({ word: 'Friday', usual: '4.0', line: '2.0 growing days since Jul 13' });
    expect(m.curve).toEqual({
      values: [0, 1, 2, 3, 4],
      todayIndex: 2,
      usual: 4,
      startLabel: 'Last mow',
      endLabel: 'Fri',
    });
    expect(m.dormant).toBe(false);
  });

  it('beyond 6 days reads the date in both places', () => {
    const slow = 68 + 9.9 * 1.177;
    const m = model(
      ready(days((n) => (n > -2 ? slow : IDEAL_COOL))),
      [mowDaysAgo(1), mowDaysAgo(5), ...HISTORY],
    );
    expect(m.next?.word).toBe('Jul 22');
    expect(m.curve?.endLabel).toBe('Jul 22');
  });

  it('Today and Due now end the curve on today', () => {
    const today = model(ready(days()), [mowDaysAgo(4), mowDaysAgo(5), ...HISTORY]);
    expect(today.next?.word).toBe('Today');
    expect(today.curve).toMatchObject({ todayIndex: 4, endLabel: 'Today' });
    expect(today.curve?.values).toHaveLength(5);
    const now = model(ready(days()), [mowDaysAgo(6), ...HISTORY]);
    expect(now.next?.word).toBe('Due now');
    expect(now.next?.line).toBe('6.0 growing days since Jul 9 - 2.0 past your usual');
    expect(now.curve?.values.at(-1)).toBe(6);
  });

  it('beyond the forecast: 2+ weeks and no curve', () => {
    const m = model(
      ready(days((n) => (n > -1 ? 45 : IDEAL_COOL))),
      [mowDaysAgo(1), mowDaysAgo(8), mowDaysAgo(15), mowDaysAgo(22)],
    );
    expect(m.next?.word).toBe('2+ weeks');
    expect(m.curve).toBeNull();
  });

  it('dormant and learning give no due answer', () => {
    const dormant = model(ready(days((n) => (n > -8 ? FROZEN : IDEAL_COOL))), [
      mowDaysAgo(10),
      ...HISTORY.map((h) => ({ ...h, startedAt: h.startedAt - 10 * 86_400_000 })),
    ]);
    expect(dormant.dormant).toBe(true);
    expect(dormant.next).toBeNull();
    const learning = model(ready(days()), [mowDaysAgo(2)]);
    expect(learning.next).toBeNull();
    expect(learning.dormant).toBe(false);
  });

  it('cached values after a failed fetch carry Updated', () => {
    const m = model(ready(days(), true, NOW - 2 * 86_400_000), [mowDaysAgo(2), mowDaysAgo(5), ...HISTORY]);
    expect(m.updated).toBe('Updated Jul 13');
    expect(model(ready(days()), [mowDaysAgo(2), mowDaysAgo(5), ...HISTORY]).updated).toBeNull();
  });

});
