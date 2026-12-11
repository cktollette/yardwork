/**
 * The dormant-season streak rule (D-110). Tests run in Texas time
 * (src/jestGlobalSetup.js). An empty week whose Thursday is in Dec through
 * Mar neither counts nor breaks a streak.
 */
import { deriveStats, isDormantWeek, isoWeekIndex } from './deriveStats';

const local = (y: number, m: number, d: number, h = 10) => new Date(y, m - 1, d, h).getTime();
const s = (startedAt: number, job?: 'leaf_cleanup' | 'pre_emergent') => ({
  startedAt,
  endedAt: startedAt + 1_800_000,
  durationSeconds: 1800,
  ...(job ? { job } : {}),
});
// Saturdays in November 2026: four weeks in a row, the last ending Nov 29.
const NOVEMBER = [7, 14, 21, 28].map((d) => s(local(2026, 11, d)));
const streak = (sessions: ReturnType<typeof s>[], now: number) => {
  const r = deriveStats(sessions, { now });
  return [r.currentStreakWeeks, r.longestStreakWeeks];
};

describe('which weeks are dormant', () => {
  it('a week is dormant when its Thursday is in December through March', () => {
    const week = (y: number, m: number, d: number) => isoWeekIndex(local(y, m, d));
    expect(isDormantWeek(week(2026, 11, 23))).toBe(false); // Thu Nov 26
    expect(isDormantWeek(week(2026, 11, 30))).toBe(true); // Thu Dec 3
    expect(isDormantWeek(week(2027, 1, 18))).toBe(true);
    expect(isDormantWeek(week(2027, 2, 22))).toBe(true); // Thu Feb 25
    expect(isDormantWeek(week(2027, 3, 1))).toBe(true); // Thu Mar 4
    expect(isDormantWeek(week(2027, 3, 29))).toBe(false); // Mon Mar 29, Thu Apr 1
    expect(isDormantWeek(week(2027, 3, 22))).toBe(true); // Thu Mar 25
    expect(isDormantWeek(week(2027, 4, 5))).toBe(false);
    expect(isDormantWeek(week(2026, 12, 28))).toBe(true); // spans New Year
    // 2027-11-29 is a Monday whose Thursday is Dec 2.
    expect(isDormantWeek(week(2027, 11, 29))).toBe(true);
    expect(isDormantWeek(week(2027, 6, 14))).toBe(false);
  });
});

describe('a streak waits out the winter', () => {
  it('in February, a November streak is still alive', () => {
    expect(streak(NOVEMBER, local(2027, 2, 17))).toEqual([4, 4]);
  });

  it('missing a November week still ends the run', () => {
    const early = NOVEMBER.slice(0, 3); // last session Nov 21
    expect(streak(early, local(2026, 12, 9))).toEqual([0, 3]);
  });

  it('the first April week is the grace week; missing it breaks the streak', () => {
    const run = NOVEMBER.concat(s(local(2026, 12, 5)));
    expect(streak(run, local(2027, 3, 24))).toEqual([5, 5]);
    // The week of Mon Mar 29 (Thu Apr 1) is the first April week: the grace week.
    expect(streak(run, local(2027, 3, 31))).toEqual([5, 5]);
    expect(streak(run, local(2027, 4, 7))).toEqual([0, 5]);
  });

  it('a streak from more than a year ago is not revived in winter', () => {
    expect(streak(NOVEMBER, local(2028, 1, 12))).toEqual([0, 4]);
  });

  it('a winter session still counts its week', () => {
    const winter = NOVEMBER.concat(s(local(2026, 12, 5)), s(local(2027, 1, 9), 'leaf_cleanup'));
    expect(streak(winter, local(2027, 2, 1))).toEqual([6, 6]);
  });

  it('mowing on into spring adds to the same run', () => {
    const run = NOVEMBER.concat(s(local(2026, 12, 5)), s(local(2027, 3, 6)), s(local(2027, 3, 13)));
    expect(streak(run, local(2027, 3, 14))).toEqual([7, 7]);
  });

  it('a gap outside winter still breaks it', () => {
    const gappy = [s(local(2026, 10, 3)), s(local(2026, 10, 17)), s(local(2026, 10, 24))];
    expect(streak(gappy, local(2026, 10, 25))).toEqual([2, 2]);
  });

  it('winter alone is no streak', () => {
    expect(streak([], local(2027, 1, 10))).toEqual([0, 0]);
    expect(streak([s(local(2027, 1, 9), 'leaf_cleanup')], local(2027, 2, 20))).toEqual([1, 1]);
  });

  it('the season opener still restarts the current streak at its week', () => {
    const withOpener = NOVEMBER.concat(
      s(local(2026, 12, 5)),
      s(local(2027, 2, 20), 'pre_emergent'),
    );
    expect(streak(withOpener, local(2027, 2, 21))).toEqual([1, 6]);
    // A Texas February opener with no mowing until April: the streak holds at 1
    // through dormant March, and April mows add to it.
    expect(streak(withOpener, local(2027, 3, 24))).toEqual([1, 6]);
    const spring = withOpener.concat(s(local(2027, 4, 3)), s(local(2027, 4, 10)));
    expect(streak(spring, local(2027, 4, 11))).toEqual([3, 8]);
  });
});
