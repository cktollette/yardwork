import { heroStatusLine, localDaysAgo, sessionHeroLabel, sessionHeroStats } from './heroModel';

// Jest runs in America/Chicago. Monday Dec 7 2026, 8 AM.
const NOW = new Date(2026, 11, 7, 8).getTime();
const at = (d: number, h = 18) => new Date(2026, 11, d, h).getTime();

describe('sessionHeroLabel', () => {
  it('today, yesterday, a weekday within 6 days, then the date', () => {
    expect(sessionHeroLabel('mow', at(7, 6), NOW)).toBe('Mowed today');
    expect(sessionHeroLabel('mow', at(6, 23), NOW)).toBe('Mowed yesterday');
    expect(sessionHeroLabel('mow', at(5), NOW)).toBe('Mowed Sat');
    expect(sessionHeroLabel('mow', at(1), NOW)).toBe('Mowed Tue');
    expect(sessionHeroLabel('mow', new Date(2026, 10, 30, 12).getTime(), NOW)).toBe('Last mow - Nov 30');
  });

  it('names a leaf cleanup and a pre-emergent', () => {
    expect(sessionHeroLabel('leaf_cleanup', at(7, 6), NOW)).toBe('Leaves cleared today');
    expect(sessionHeroLabel('leaf_cleanup', at(1, 12) - 10 * 86_400_000, NOW)).toBe(
      'Last leaf cleanup - Nov 21',
    );
    expect(sessionHeroLabel('pre_emergent', at(6), NOW)).toBe('Pre-emergent down yesterday');
    expect(sessionHeroLabel('pre_emergent', at(1, 12) - 20 * 86_400_000, NOW)).toBe(
      'Last pre-emergent - Nov 11',
    );
  });

  it('counts calendar days, not 24-hour spans, across the DST change', () => {
    // Nov 1 2026 is the fall-back day; Oct 31 23:30 to Nov 2 00:30 is 2 days.
    const nov2 = new Date(2026, 10, 2, 0, 30).getTime();
    expect(localDaysAgo(new Date(2026, 9, 31, 23, 30).getTime(), nov2)).toBe(2);
  });

  it('a session dated after now (a clock change) reads as a date', () => {
    expect(sessionHeroLabel('mow', at(9), NOW)).toBe('Last mow - Dec 9');
  });
});

describe('sessionHeroStats', () => {
  it('the first three the session has: sq ft, height, bags, steps', () => {
    expect(
      sessionHeroStats({
        coveredSqFt: 2503.4,
        hocInches: 2.5,
        clippingBags: 1,
        activity: { steps: 4120, distanceMi: 1, capturedAt: '' },
      }),
    ).toEqual([
      { value: '2,503', label: 'sq ft' },
      { value: '2.5"', label: 'height' },
      { value: '1', label: 'bag' },
    ]);
  });

  it('skips what is missing; zero bags is a real answer; none is an empty list', () => {
    expect(
      sessionHeroStats({ coveredSqFt: 0, clippingBags: 0, activity: { steps: 900, distanceMi: 0, capturedAt: '' } }),
    ).toEqual([
      { value: '0', label: 'bags' },
      { value: '900', label: 'steps' },
    ]);
    expect(sessionHeroStats({ coveredSqFt: Number.NaN })).toEqual([]);
  });
});

describe('heroStatusLine', () => {
  it('says nothing in the good state', () => {
    expect(heroStatusLine('mowedThisWeek')).toBeNull();
    expect(heroStatusLine('inProgress')).toBe('Mowing now');
    expect(heroStatusLine('streakAtRisk')).toBe('Mow to keep your streak');
    expect(heroStatusLine('onHold')).toBe('Streak on hold for winter');
    expect(heroStatusLine('streakLapsed')).toBe('Start a new streak');
  });
});
