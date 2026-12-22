import { buildShareCardModel } from '../share/shareCardModel';
import { deriveStats } from '../stats/deriveStats';
import { buildLogCard } from './logFeed';
import type { Mow, Zone } from './models';
import { buildMowDetailModel } from './mowDetailModel';
import { buildMowSavedModel } from './mowSavedModel';
import { isSeasonOpener, seasonOpenAt, seasonOpener, seasonOpenerLabel } from './seasonOpener';

const DAY = 86_400_000;
const WEEK = 7 * DAY;
// Wednesday 2027-03-10 18:00 UTC (noon in Texas).
const NOW = Date.UTC(2027, 2, 10, 18);
const SQUARE: [number, number][] = [
  [-97, 32.9],
  [-96.999, 32.9],
  [-96.999, 32.901],
  [-97, 32.901],
  [-97, 32.9],
];
const ZONES: Zone[] = [{ id: 'z1', name: 'Front', vertices: SQUARE, areaSqFt: 6200 } as Zone];

function s(id: string, startedAt: number, extra: Partial<Mow> = {}): Mow {
  return {
    id,
    propertyId: 'p1',
    startedAt,
    endedAt: startedAt + 30 * 60_000,
    durationSeconds: 30 * 60,
    ...extra,
  };
}
const pre = (id: string, startedAt: number, extra: Partial<Mow> = {}) =>
  s(id, startedAt, { job: 'pre_emergent', ...extra });

// A winter run: one session a week for the 12 weeks before this one.
const WINTER = Array.from({ length: 12 }, (_, i) =>
  s(`w${i}`, NOW - (i + 1) * WEEK, { job: 'leaf_cleanup' }),
);

describe('which session opens the season', () => {
  it('the earliest pre-emergent this year, whatever order the log is in', () => {
    const a = pre('a', NOW - 2 * DAY);
    const b = pre('b', NOW - 9 * DAY);
    expect(seasonOpener([a, b, s('m', NOW - 20 * DAY)], NOW)?.id).toBe('b');
    expect(seasonOpener([b, a], NOW)?.id).toBe('b');
  });

  it('deleting the opener hands it to the next pre-emergent that year', () => {
    const a = pre('a', NOW - 2 * DAY);
    const b = pre('b', NOW - 9 * DAY);
    expect(isSeasonOpener(a, [a, b], NOW)).toBe(false);
    expect(isSeasonOpener(a, [a], NOW)).toBe(true);
  });

  it('a pre-emergent dated last year is not an opener; neither is a mow or leaf cleanup', () => {
    const lastYear = pre('ly', Date.UTC(2026, 9, 1, 18));
    expect(
      seasonOpener([lastYear, s('m', NOW - DAY), s('l', NOW - DAY, { job: 'leaf_cleanup' })], NOW),
    ).toBeNull();
    expect(seasonOpenAt([lastYear], NOW)).toBeNull();
  });

  it('only January to June can open the season; a fall pre-emergent never does (D-119)', () => {
    const SEPT = Date.UTC(2027, 8, 20, 18);
    const fall = pre('fall', SEPT);
    expect(seasonOpener([fall], SEPT + DAY)).toBeNull();
    expect(seasonOpenAt([fall], SEPT + DAY)).toBeNull();
    // A spring one that year still opens it, and the fall one stays ordinary.
    const spring = pre('spring', NOW);
    expect(seasonOpener([fall, spring], SEPT + DAY)?.id).toBe('spring');
    expect(isSeasonOpener(fall, [fall, spring], SEPT + DAY)).toBe(false);
    // The edges, in local time: June 30 opens it, July 1 does not.
    const june30 = pre('j', new Date(2027, 5, 30, 20).getTime());
    const july1 = pre('k', new Date(2027, 6, 1, 6).getTime());
    expect(seasonOpener([june30], SEPT)?.id).toBe('j');
    expect(seasonOpener([july1], SEPT)).toBeNull();
    // A late-December one is never the opener, that year or the next.
    const dec31 = pre('d', new Date(2027, 11, 31, 10).getTime());
    expect(seasonOpener([dec31], new Date(2027, 11, 31, 12).getTime())).toBeNull();
    expect(seasonOpener([dec31], new Date(2028, 0, 2, 12).getTime())).toBeNull();
  });

  it('a fall pre-emergent does not reset the summer streak', () => {
    const SEPT = Date.UTC(2027, 8, 22, 18);
    const summer = Array.from({ length: 10 }, (_, i) => s(`m${i}`, SEPT - (i + 1) * WEEK));
    const withFall = deriveStats([...summer, pre('fall', SEPT - DAY)], { now: SEPT });
    const without = deriveStats([...summer, s('m', SEPT - DAY)], { now: SEPT });
    expect(withFall.currentStreakWeeks).toBe(11);
    expect(withFall.currentStreakWeeks).toBe(without.currentStreakWeeks);
  });

  it('breaks an exact tie by id', () => {
    const t = NOW - DAY;
    expect(seasonOpener([pre('z', t), pre('a', t)], NOW)?.id).toBe('a');
  });

  it('labels the Mow detail row with the year', () => {
    expect(seasonOpenerLabel(NOW)).toBe('2027 season opener');
  });
});

describe('the streak restarts from the opener', () => {
  it('before any opener the winter streak counts as today', () => {
    expect(deriveStats([s('now', NOW - DAY), ...WINTER], { now: NOW }).currentStreakWeeks).toBe(13);
  });

  it('the opener week is week 1; the longest streak keeps the winter run', () => {
    const stats = deriveStats([pre('open', NOW - DAY), ...WINTER], { now: NOW });
    expect(stats.currentStreakWeeks).toBe(1);
    expect(stats.longestStreakWeeks).toBe(13);
  });

  it('counts on from the opener week', () => {
    const opened = pre('open', NOW - 2 * WEEK);
    const sessions = [s('now', NOW - DAY), s('m1', NOW - WEEK), opened, ...WINTER.slice(2)];
    expect(deriveStats(sessions, { now: NOW }).currentStreakWeeks).toBe(3);
  });

  it('a later pre-emergent does not cut again', () => {
    const sessions = [pre('again', NOW - DAY), s('m1', NOW - WEEK), pre('open', NOW - 2 * WEEK)];
    expect(deriveStats(sessions, { now: NOW }).currentStreakWeeks).toBe(3);
  });

  it('an explicit null turns the cut off; an explicit time sets it', () => {
    const sessions = [pre('open', NOW - DAY), ...WINTER];
    expect(deriveStats(sessions, { now: NOW, seasonOpenAt: null }).currentStreakWeeks).toBe(13);
    expect(
      deriveStats(sessions, { now: NOW, seasonOpenAt: NOW - 3 * WEEK }).currentStreakWeeks,
    ).toBe(4);
  });
});

describe('Mow saved, opener variant', () => {
  it('this week: SEASON WEEK, the year, a fresh start, Share season open, no best pace', () => {
    const opener = pre('open', NOW - 60_000);
    const mows = [1, 2, 3, 4].map((w) => s(`m${w}`, NOW - w * WEEK));
    const model = buildMowSavedModel(opener, [opener, ...mows, ...WINTER], ZONES, NOW);
    expect(model).toMatchObject({
      title: '2027 season open',
      ringLabel: 'SEASON WEEK',
      line: 'Your streak starts fresh today.',
      shareLabel: 'Share season open',
      streak: 1,
      ringFull: true,
      bestPaceLabel: null,
    });
    expect(model.cells.map((c) => c.label)).toEqual(['time', 'sq ft']);
  });

  it('a late log: the real streak since that week, and when the season opened', () => {
    const opener = pre('open', Date.UTC(2027, 2, 2, 18)); // Tue Mar 2, last week
    const model = buildMowSavedModel(opener, [opener, s('m', NOW - DAY)], ZONES, NOW);
    expect(model.streak).toBe(2);
    expect(model.line).toBe('Season open since Mar 2.');
    expect(model.title).toBe('2027 season open');
  });

  it('any other session keeps the standard screen', () => {
    const opener = pre('open', NOW - WEEK);
    const later = pre('later', NOW - DAY);
    const model = buildMowSavedModel(later, [later, opener], ZONES, NOW);
    expect(model.title).toBe('Pre-emergent saved');
    expect(model.ringLabel).toBe('WEEK STREAK');
  });
});

describe('the opener elsewhere', () => {
  const opener = pre('open', NOW - DAY, {
    preEmergent: { product: 'Prodiamine', rate: { value: 0.37, unit: 'oz_per_k' } },
    weather: { tempF: 61, condition: 'Clear' } as Mow['weather'],
  });

  it('share card: SEASON OPEN over the year; sq ft, time, temp; product and rate', () => {
    const model = buildShareCardModel(opener, ZONES, { seasonOpener: true });
    expect(model.sheetTitle).toBe('Share season open');
    expect(model.eyebrow).toBe('SEASON OPEN');
    expect([model.heroValue, model.heroUnit]).toEqual(['2027', null]);
    expect(model.stats).toEqual([
      { value: '6,200', label: 'sq ft' },
      { value: '30:00', label: 'time' },
      { value: '61F', label: 'temp' },
    ]);
    expect(model.footerLabel).toBe('Prodiamine - 0.37 oz / 1,000 sq ft');
    // No lawn: the sq ft cell is left out.
    expect(
      buildShareCardModel(opener, [], { seasonOpener: true }).stats.map((c) => c.label),
    ).toEqual(['time', 'temp']);
  });

  it('Mow detail: a Season row first; not on any other pre-emergent', () => {
    expect(
      buildMowDetailModel(opener, ZONES, { seasonOpener: true }).jobRows.map((r) => r.label),
    ).toEqual(['Season', 'Product', 'Rate']);
    expect(buildMowDetailModel(opener, ZONES, { seasonOpener: true }).jobRows[0].value).toBe(
      '2027 season opener',
    );
    expect(buildMowDetailModel(opener, ZONES).jobRows.map((r) => r.label)).toEqual([
      'Product',
      'Rate',
    ]);
  });

  it('Log: a Season opener pill, only on the opener and only on a pre-emergent', () => {
    expect(buildLogCard(opener, ZONES, { seasonOpener: true }).seasonPill).toBe('Season opener');
    expect(buildLogCard(opener, ZONES).seasonPill).toBeNull();
    expect(buildLogCard(s('m', NOW), ZONES, { seasonOpener: true }).seasonPill).toBeNull();
  });
});

describe('the season edges', () => {
  // Local-time constructors, so the year rule holds in any TZ.
  const NEW_YEAR = new Date(2027, 0, 1, 12).getTime();

  it('a pre-emergent from last December does not open this season', () => {
    const lastYear = pre('dec', new Date(2026, 11, 31, 9).getTime());
    expect(seasonOpener([lastYear], NEW_YEAR)).toBeNull();
    expect(seasonOpenAt([lastYear], NEW_YEAR)).toBeNull();
  });

  it('a pre-emergent on January 1 opens the season', () => {
    const jan1 = pre('jan1', new Date(2027, 0, 1, 9).getTime());
    const dec = pre('dec', new Date(2026, 11, 31, 9).getTime());
    expect(seasonOpener([dec, jan1], NEW_YEAR)?.id).toBe('jan1');
  });

  it('a pre-emergent dated after now does not open the season or zero the streak', () => {
    const future = pre('later', NOW + 3 * DAY);
    expect(seasonOpener([future], NOW)).toBeNull();
    const thisWeek = s('m', NOW - DAY);
    const stats = deriveStats([...WINTER, thisWeek, future], { now: NOW });
    expect(stats.currentStreakWeeks).toBeGreaterThan(0);
  });
});
