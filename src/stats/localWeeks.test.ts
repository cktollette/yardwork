/**
 * Weeks are cut at the user's local Monday 00:00 (D-109), not Monday 00:00 UTC.
 * Tests run in Texas time (src/jestGlobalSetup.js), so the Sunday evening case
 * is the real one: Monday 00:00 UTC is Sunday 6 pm (CST) there.
 */
import { deriveStats, hasMowInCurrentWeek, isoWeekIndex } from './deriveStats';
import { formatWeekStart, weeklyMinutes } from './weeklyChart';

const at = (iso: string) => Date.parse(iso);
const mow = (startedAt: number) => ({
  startedAt,
  endedAt: startedAt + 1_800_000,
  durationSeconds: 1800,
});

// Sunday 2026-12-06, 7 pm in Dallas = Monday 2026-12-07 01:00 UTC.
const SUNDAY_EVENING_TX = at('2026-12-07T01:00:00Z');
// Saturday 2026-12-05, 10 am in Dallas.
const SATURDAY_TX = at('2026-12-05T16:00:00Z');
// Monday 2026-12-07, 9 am in Dallas.
const MONDAY_TX = at('2026-12-07T15:00:00Z');

describe('local-time weeks (Texas)', () => {
  it('the time zone is pinned to Texas', () => {
    expect(new Date(SUNDAY_EVENING_TX).getDay()).toBe(0);
    expect(new Date(SUNDAY_EVENING_TX).getHours()).toBe(19);
  });

  it('a Sunday evening mow counts in the week it was mowed, with Saturday', () => {
    expect(isoWeekIndex(SUNDAY_EVENING_TX)).toBe(isoWeekIndex(SATURDAY_TX));
    expect(isoWeekIndex(MONDAY_TX)).toBe(isoWeekIndex(SUNDAY_EVENING_TX) + 1);
  });

  it("the ring on Sunday night is full from that evening's mow", () => {
    const lateSunday = at('2026-12-07T04:00:00Z'); // Sunday 10 pm local
    expect(hasMowInCurrentWeek([mow(SUNDAY_EVENING_TX)], lateSunday)).toBe(true);
  });

  it('a Sunday evening mow every week is one unbroken streak', () => {
    const WEEK = 7 * 86_400_000;
    const sundays = [0, 1, 2, 3].map((i) => mow(SUNDAY_EVENING_TX - i * WEEK));
    const s = deriveStats(sundays, { now: SUNDAY_EVENING_TX + 3_600_000 });
    expect(s.currentStreakWeeks).toBe(4);
    expect(s.longestStreakWeeks).toBe(4);
  });

  it('existing logs can count differently: Saturday plus Sunday evening was two UTC weeks, now one', () => {
    // Under UTC weeks these two sat in adjacent weeks (a 2-week streak); now
    // they share a week, so the streak counts 1. The digest says so once.
    const s = deriveStats([mow(SATURDAY_TX), mow(SUNDAY_EVENING_TX)], {
      now: SUNDAY_EVENING_TX + 3_600_000,
    });
    expect(s.currentStreakWeeks).toBe(1);
  });

  it('the chart puts the Sunday evening mow in the same bar and labels local Mondays', () => {
    const weeks = weeklyMinutes([mow(SATURDAY_TX), mow(SUNDAY_EVENING_TX)], SUNDAY_EVENING_TX);
    expect(weeks[11].minutes).toBe(60);
    expect(formatWeekStart(weeks[11].startMs)).toBe('Nov 30');
    expect(new Date(weeks[11].startMs).getHours()).toBe(0);
  });

  it('a week across the DST change is still one week', () => {
    // 2027-03-14 is the spring-forward Sunday. Monday the 8th to Sunday the 14th.
    const mon = new Date(2027, 2, 8, 0, 0).getTime();
    const sunLate = new Date(2027, 2, 14, 23, 59).getTime();
    expect(isoWeekIndex(sunLate)).toBe(isoWeekIndex(mon));
    expect(isoWeekIndex(new Date(2027, 2, 15, 0, 0).getTime())).toBe(isoWeekIndex(mon) + 1);
  });

  it('the fall-back week (Nov 1) is one week too', () => {
    const mon = new Date(2026, 9, 26, 0, 0).getTime();
    expect(isoWeekIndex(new Date(2026, 10, 1, 23, 59).getTime())).toBe(isoWeekIndex(mon));
    expect(isoWeekIndex(new Date(2026, 10, 2, 0, 0).getTime())).toBe(isoWeekIndex(mon) + 1);
  });

  it('a week across New Year is one week, and the chart labels it Dec 28', () => {
    const mon = new Date(2026, 11, 28, 0, 0).getTime();
    const sunLate = new Date(2027, 0, 3, 23, 59).getTime();
    expect(isoWeekIndex(sunLate)).toBe(isoWeekIndex(mon));
    const weeks = weeklyMinutes([mow(mon + 3_600_000), mow(sunLate - 3_600_000)], sunLate);
    expect(weeks[11].minutes).toBe(60);
    expect(weeks[11].startMs).toBe(mon);
    expect(formatWeekStart(weeks[11].startMs)).toBe('Dec 28');
    expect(formatWeekStart(weeks[10].startMs)).toBe('Dec 21');
  });
});
