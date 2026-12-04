import {
  deriveStats,
  hasMowInCurrentWeek,
  isoWeekIndex,
  MIN_MOWS_FOR_AVG_HOC,
  MIN_MOWS_FOR_MOST_USED_TOOL,
  type StatsMow,
} from './deriveStats';

/**
 * Build a mow from an ISO-8601 UTC timestamp. We use explicit `Z` (UTC) strings
 * so week bucketing is deterministic regardless of the test runner's timezone —
 * deriveStats buckets ISO weeks in UTC.
 */
function mow(startISO: string, durationSeconds = 1800): StatsMow {
  const startedAt = Date.parse(startISO);
  return { startedAt, endedAt: startedAt + durationSeconds * 1000, durationSeconds };
}

/** Like `mow`, but carries a height of cut (inches). */
function mowH(startISO: string, hocInches: number, durationSeconds = 1800): StatsMow {
  return { ...mow(startISO, durationSeconds), hocInches };
}

// Reference calendar (2026): Jul 1 = Wed, Jul 4 = Sat, Jul 5 = Sun, Jul 6 = Mon.
const NOW = Date.parse('2026-07-22T12:00:00Z'); // a Wednesday

describe('deriveStats — lifetime + gating', () => {
  it('empty log: zeros, and every gated stat is null (no polygon)', () => {
    const s = deriveStats([], { now: NOW });
    expect(s.lifetimeMows).toBe(0);
    expect(s.lifetimeHours).toBe(0);
    expect(s.lifetimeAreaSqFt).toBeNull();
    expect(s.avgDaysBetweenMows).toBeNull();
    expect(s.avgMowsPerWeek30d).toBeNull();
    expect(s.currentStreakWeeks).toBe(0);
    expect(s.longestStreakWeeks).toBe(0);
    expect(s.sqFtPerMinute).toBeNull();
    expect(s.averageHocInches).toBeNull();
    expect(s.mostUsedTool).toBeNull();
    expect(s.runnerUpTool).toBeNull();
  });

  it('empty log with a polygon: lifetime area is 0, efficiency still null (no mows)', () => {
    const s = deriveStats([], { now: NOW, areaSqFt: 5000 });
    expect(s.lifetimeAreaSqFt).toBe(0);
    expect(s.sqFtPerMinute).toBeNull();
  });

  it('1 mow: counts it, averages still gated (need 3)', () => {
    const s = deriveStats([mow('2026-07-20T10:00:00Z', 3600)], { now: NOW });
    expect(s.lifetimeMows).toBe(1);
    expect(s.lifetimeHours).toBeCloseTo(1, 10); // 3600s = 1h
    expect(s.avgDaysBetweenMows).toBeNull();
    expect(s.avgMowsPerWeek30d).toBeNull();
  });

  it('2 mows: averages remain gated at exactly one below the threshold', () => {
    const s = deriveStats(
      [mow('2026-07-13T10:00:00Z'), mow('2026-07-20T10:00:00Z')],
      { now: NOW },
    );
    expect(s.lifetimeMows).toBe(2);
    expect(s.avgDaysBetweenMows).toBeNull();
    expect(s.avgMowsPerWeek30d).toBeNull();
  });

  it('3 mows: averages unlock with expected values', () => {
    const s = deriveStats(
      [
        mow('2026-07-06T10:00:00Z'),
        mow('2026-07-13T10:00:00Z'),
        mow('2026-07-20T10:00:00Z'),
      ],
      { now: NOW },
    );
    expect(s.lifetimeMows).toBe(3);
    // span Jul 6 -> Jul 20 = 14 days over 2 gaps = 7 days/mow
    expect(s.avgDaysBetweenMows).toBeCloseTo(7, 10);
    // all 3 fall within the last 30 days: 3 * 7 / 30
    expect(s.avgMowsPerWeek30d).toBeCloseTo((3 * 7) / 30, 10);
  });

  it('gates avgMowsPerWeek30d on total history, but only counts mows in the last 30 days', () => {
    const s = deriveStats(
      [
        mow('2026-01-01T10:00:00Z'), // > 30 days before NOW
        mow('2026-01-08T10:00:00Z'), // > 30 days before NOW
        mow('2026-07-20T10:00:00Z'), // within 30 days
      ],
      { now: NOW },
    );
    // 3 mows total => gate passes; only 1 is inside the 30-day window
    expect(s.avgMowsPerWeek30d).toBeCloseTo((1 * 7) / 30, 10);
    // avg-days-between still uses the full span (Jan 1 -> Jul 20)
    const spanDays = (Date.parse('2026-07-20T10:00:00Z') - Date.parse('2026-01-01T10:00:00Z')) / 86_400_000;
    expect(s.avgDaysBetweenMows).toBeCloseTo(spanDays / 2, 6);
  });
});

describe('deriveStats — polygon gating for area stats', () => {
  const mows = [mow('2026-07-20T10:00:00Z', 1800)]; // 30 min

  it('missing polygon: area stats are null', () => {
    const s = deriveStats(mows, { now: NOW });
    expect(s.lifetimeAreaSqFt).toBeNull();
    expect(s.sqFtPerMinute).toBeNull();
  });

  it('null/zero area is treated as "no polygon"', () => {
    expect(deriveStats(mows, { now: NOW, areaSqFt: null }).sqFtPerMinute).toBeNull();
    expect(deriveStats(mows, { now: NOW, areaSqFt: 0 }).sqFtPerMinute).toBeNull();
  });

  it('with a polygon: lifetime area and efficiency compute', () => {
    const s = deriveStats(mows, { now: NOW, areaSqFt: 6000 });
    expect(s.lifetimeAreaSqFt).toBe(6000); // 6000 * 1 mow
    // 6000 sqft covered in 30 minutes => 200 sqft/min
    expect(s.sqFtPerMinute).toBeCloseTo(200, 10);
  });

  it('efficiency averages area-per-minute across multiple mows', () => {
    // two mows, 6000 sqft each, 30 min + 60 min => 12000 sqft / 90 min
    const s = deriveStats(
      [mow('2026-07-13T10:00:00Z', 1800), mow('2026-07-20T10:00:00Z', 3600)],
      { now: NOW, areaSqFt: 6000 },
    );
    expect(s.sqFtPerMinute).toBeCloseTo(12000 / 90, 10);
  });
});

describe('deriveStats — per-mow zone coverage', () => {
  const full = mow('2026-07-13T10:00:00Z', 1800); // 30 min, whole lawn
  const partial: StatsMow = { ...mow('2026-07-20T10:00:00Z', 1800), coveredAreaSqFt: 2000 };

  it('a partial mow contributes only its covered area, lowering the totals', () => {
    // Both mows whole-lawn (6000 each): 12000 sqft over 60 min => 200/min.
    const whole = deriveStats([full, { ...partial, coveredAreaSqFt: undefined }], {
      now: NOW,
      areaSqFt: 6000,
    });
    // Second mow covered only 2000 (a subset): 6000 + 2000 = 8000 over 60 min.
    const mixed = deriveStats([full, partial], { now: NOW, areaSqFt: 6000 });

    expect(whole.lifetimeAreaSqFt).toBe(12000);
    expect(mixed.lifetimeAreaSqFt).toBe(8000); // subset selection changed the sum
    expect(mixed.lifetimeAreaSqFt).toBeLessThan(whole.lifetimeAreaSqFt as number);
    expect(mixed.sqFtPerMinute).toBeCloseTo(8000 / 60, 10);
    expect(mixed.sqFtPerMinute as number).toBeLessThan(whole.sqFtPerMinute as number);
  });

  it('a mow without coveredAreaSqFt falls back to the whole lawn (back-compat)', () => {
    // No coveredAreaSqFt anywhere => identical to plain area × count.
    const s = deriveStats([full], { now: NOW, areaSqFt: 6000 });
    expect(s.lifetimeAreaSqFt).toBe(6000);
  });
});

describe('deriveStats — average height of cut', () => {
  it('is null when no mow has a height of cut, even with plenty of mows', () => {
    const s = deriveStats(
      [
        mow('2026-07-06T10:00:00Z'),
        mow('2026-07-13T10:00:00Z'),
        mow('2026-07-20T10:00:00Z'),
      ],
      { now: NOW },
    );
    expect(s.averageHocInches).toBeNull();
  });

  it('stays gated at exactly one below the threshold (2 mows with a HOC)', () => {
    const s = deriveStats(
      [mowH('2026-07-13T10:00:00Z', 2.5), mowH('2026-07-20T10:00:00Z', 3)],
      { now: NOW },
    );
    expect(s.averageHocInches).toBeNull();
  });

  it('unlocks at exactly 3 mows with a HOC', () => {
    const s = deriveStats(
      [
        mowH('2026-07-06T10:00:00Z', 2.5),
        mowH('2026-07-13T10:00:00Z', 3),
        mowH('2026-07-20T10:00:00Z', 3.5),
      ],
      { now: NOW },
    );
    // (2.5 + 3 + 3.5) / 3 = 3
    expect(s.averageHocInches).toBe(3);
  });

  it('averages only the mows that have a HOC, ignoring the rest', () => {
    const s = deriveStats(
      [
        mowH('2026-07-01T10:00:00Z', 2),
        mow('2026-07-06T10:00:00Z'), // no HOC — excluded
        mowH('2026-07-13T10:00:00Z', 2.5),
        mow('2026-07-18T10:00:00Z'), // no HOC — excluded
        mowH('2026-07-20T10:00:00Z', 3),
      ],
      { now: NOW },
    );
    // 5 mows total but only 3 have a HOC: (2 + 2.5 + 3) / 3 = 2.5
    expect(s.averageHocInches).toBe(2.5);
  });

  it('rounds the mean to two decimals', () => {
    const s = deriveStats(
      [
        mowH('2026-07-06T10:00:00Z', 2.5),
        mowH('2026-07-13T10:00:00Z', 2.75),
        mowH('2026-07-20T10:00:00Z', 2.75),
      ],
      { now: NOW },
    );
    // (2.5 + 2.75 + 2.75) / 3 = 2.6666... -> 2.67
    expect(s.averageHocInches).toBe(2.67);
  });
});

describe('isoWeekIndex — Sunday vs Monday week boundary', () => {
  it('Saturday and Sunday of the same weekend share one ISO week', () => {
    expect(isoWeekIndex(Date.parse('2026-07-04T12:00:00Z'))).toBe(
      isoWeekIndex(Date.parse('2026-07-05T12:00:00Z')),
    );
  });

  it('Sunday and the following Monday are adjacent ISO weeks', () => {
    const sun = isoWeekIndex(Date.parse('2026-07-05T12:00:00Z'));
    const mon = isoWeekIndex(Date.parse('2026-07-06T12:00:00Z'));
    expect(mon - sun).toBe(1);
  });
});

describe('deriveStats — streaks (ISO weeks, grace week)', () => {
  it('two mows in the same ISO week count as a single streak week', () => {
    const s = deriveStats(
      [mow('2026-07-04T10:00:00Z'), mow('2026-07-05T10:00:00Z')], // Sat + Sun
      { now: Date.parse('2026-07-05T18:00:00Z') },
    );
    expect(s.longestStreakWeeks).toBe(1);
    expect(s.currentStreakWeeks).toBe(1);
  });

  it('Sunday then Monday spans two ISO weeks => streak of 2', () => {
    const s = deriveStats(
      [mow('2026-07-05T10:00:00Z'), mow('2026-07-06T10:00:00Z')], // Sun + Mon
      { now: Date.parse('2026-07-06T18:00:00Z') }, // now in the Monday week
    );
    expect(s.longestStreakWeeks).toBe(2);
    expect(s.currentStreakWeeks).toBe(2);
  });

  it('a mow in the current ISO week counts immediately', () => {
    // NOW is the week of Jul 20-26. Mows in that week + the prior week.
    const s = deriveStats(
      [mow('2026-07-15T10:00:00Z'), mow('2026-07-22T10:00:00Z')],
      { now: NOW },
    );
    expect(s.currentStreakWeeks).toBe(2);
  });

  it('grace week: an empty current week does not break the streak', () => {
    // Mows in the two weeks before NOW's week, nothing in NOW's week.
    const s = deriveStats(
      [mow('2026-07-08T10:00:00Z'), mow('2026-07-15T10:00:00Z')],
      { now: NOW }, // NOW week (Jul 20-26) is empty
    );
    expect(s.currentStreakWeeks).toBe(2); // grace: run ending last week survives
    expect(s.longestStreakWeeks).toBe(2);
  });

  it('a fully-elapsed empty week breaks the current streak', () => {
    // Most recent mow is two weeks before NOW's week => gap of 2 => broken.
    const s = deriveStats(
      [mow('2026-07-01T10:00:00Z'), mow('2026-07-08T10:00:00Z')],
      { now: NOW }, // gap of 2 empty weeks (Jul 13-19, Jul 20-26)
    );
    expect(s.currentStreakWeeks).toBe(0);
    expect(s.longestStreakWeeks).toBe(2); // history still had a 2-week run
  });

  it('longest streak is the longest consecutive run, ignoring gaps', () => {
    const s = deriveStats(
      [
        mow('2026-06-01T10:00:00Z'), // week A
        mow('2026-06-08T10:00:00Z'), // A+1
        mow('2026-06-15T10:00:00Z'), // A+2  (run of 3)
        // gap
        mow('2026-07-06T10:00:00Z'), // later
        mow('2026-07-13T10:00:00Z'), // +1  (run of 2)
      ],
      { now: NOW },
    );
    expect(s.longestStreakWeeks).toBe(3);
  });
});

// Supplementary coverage for the HomeScreen dashboard (PR 2b): the specific
// cases the dashboard leans on — same calendar-day mows and multi-mow totals.
describe('deriveStats — same-day mows and totals', () => {
  it('two mows on the same calendar day count as one streak week', () => {
    const s = deriveStats(
      [
        mow('2026-07-20T08:00:00Z'), // Mon morning
        mow('2026-07-20T18:00:00Z'), // Mon evening, same day
      ],
      { now: NOW },
    );
    expect(s.lifetimeMows).toBe(2);
    expect(s.currentStreakWeeks).toBe(1);
    expect(s.longestStreakWeeks).toBe(1);
  });

  it('sums durations and area across multiple mows', () => {
    const s = deriveStats(
      [
        mow('2026-07-06T10:00:00Z', 1800), // 0.5h
        mow('2026-07-13T10:00:00Z', 3600), // 1.0h
        mow('2026-07-20T10:00:00Z', 5400), // 1.5h
      ],
      { now: NOW, areaSqFt: 5000 },
    );
    expect(s.lifetimeMows).toBe(3);
    expect(s.lifetimeHours).toBeCloseTo(3, 10); // 0.5 + 1 + 1.5
    expect(s.lifetimeAreaSqFt).toBe(15000); // 5000 * 3 mows
  });
});

describe('deriveStats — most-used tool (subset gate + runner-up)', () => {
  const toolMow = (startISO: string, toolTypes: string[]): StatsMow => ({
    ...mow(startISO),
    toolTypes: toolTypes as StatsMow['toolTypes'],
  });

  it('is gated null below 3 mows that recorded a tool', () => {
    const s = deriveStats(
      [toolMow('2026-07-10T12:00:00Z', ['mower']), toolMow('2026-07-11T12:00:00Z', ['mower'])],
      { now: NOW },
    );
    expect(s.mostUsedTool).toBeNull();
    expect(s.runnerUpTool).toBeNull();
  });

  it('stays gated when tools are sparse in a large log (only 2 tagged of many)', () => {
    const s = deriveStats(
      [
        mow('2026-07-01T12:00:00Z'),
        mow('2026-07-02T12:00:00Z'),
        mow('2026-07-03T12:00:00Z'),
        toolMow('2026-07-04T12:00:00Z', ['trimmer']),
        toolMow('2026-07-05T12:00:00Z', ['trimmer']),
      ],
      { now: NOW },
    );
    expect(s.mostUsedTool).toBeNull();
  });

  it('unlocks at 3 tagged mows and reports the top tool with its mow count', () => {
    const s = deriveStats(
      [
        toolMow('2026-07-08T12:00:00Z', ['mower', 'trimmer']),
        toolMow('2026-07-09T12:00:00Z', ['mower']),
        toolMow('2026-07-10T12:00:00Z', ['mower', 'edger']),
      ],
      { now: NOW },
    );
    expect(s.mostUsedTool).toEqual({ type: 'mower', count: 3 });
    // trimmer and edger both on 1; canonical order makes trimmer the runner-up.
    expect(s.runnerUpTool).toEqual({ type: 'trimmer', count: 1 });
  });

  it('runner-up is null when only one tool type appears across the log', () => {
    const s = deriveStats(
      [
        toolMow('2026-07-08T12:00:00Z', ['blower']),
        toolMow('2026-07-09T12:00:00Z', ['blower']),
        toolMow('2026-07-10T12:00:00Z', ['blower']),
      ],
      { now: NOW },
    );
    expect(s.mostUsedTool).toEqual({ type: 'blower', count: 3 });
    expect(s.runnerUpTool).toBeNull();
  });
});

describe('lifetimeDistanceMi (gated on activity data)', () => {
  const withDist = (startISO: string, distanceMi: number): StatsMow => ({
    ...mow(startISO),
    activity: { distanceMi },
  });

  it('is null when no mow captured activity', () => {
    const s = deriveStats([mow('2026-07-20T10:00:00Z')], { now: NOW });
    expect(s.lifetimeDistanceMi).toBeNull();
  });

  it('sums distance across activity-bearing mows (2 decimals), ignoring the rest', () => {
    const s = deriveStats(
      [
        withDist('2026-07-18T10:00:00Z', 0.9),
        mow('2026-07-19T10:00:00Z'), // no activity — ignored
        withDist('2026-07-20T10:00:00Z', 1.234),
      ],
      { now: NOW },
    );
    expect(s.lifetimeDistanceMi).toBe(2.13); // 0.9 + 1.234 -> 2.134 -> 2.13
  });
});

describe('hasMowInCurrentWeek (same Monday-based UTC weeks as the streak)', () => {
  // 2026-11-30 is a Monday; 2026-12-06 is the Sunday that closes that ISO week.
  const MON = Date.UTC(2026, 10, 30, 0, 0, 0);
  const SUN_LATE = Date.UTC(2026, 11, 6, 23, 59, 59);
  const PREV_SUN_LATE = Date.UTC(2026, 10, 29, 23, 59, 59);
  const NEXT_MON = Date.UTC(2026, 11, 7, 0, 0, 0);

  it('is false for an empty log', () => {
    expect(hasMowInCurrentWeek([], MON)).toBe(false);
  });

  it('is true for a mow anywhere from Monday 00:00 to Sunday 23:59 UTC of the current week', () => {
    expect(hasMowInCurrentWeek([{ startedAt: MON }], SUN_LATE)).toBe(true);
    expect(hasMowInCurrentWeek([{ startedAt: SUN_LATE }], MON)).toBe(true);
  });

  it('is false when the only mows fall in the previous or the next week', () => {
    expect(hasMowInCurrentWeek([{ startedAt: PREV_SUN_LATE }], MON)).toBe(false);
    expect(hasMowInCurrentWeek([{ startedAt: NEXT_MON }], SUN_LATE)).toBe(false);
  });

  it('agrees with the streak: a current-week mow counts toward currentStreakWeeks', () => {
    const lastWeek = { startedAt: PREV_SUN_LATE, endedAt: PREV_SUN_LATE + 1000, durationSeconds: 1 };
    const atRisk = deriveStats([lastWeek], { now: MON });
    expect(atRisk.currentStreakWeeks).toBe(1); // grace week keeps the streak alive
    expect(hasMowInCurrentWeek([lastWeek], MON)).toBe(false); // but the ring is empty

    const thisWeek = { startedAt: MON, endedAt: MON + 1000, durationSeconds: 1 };
    expect(deriveStats([lastWeek, thisWeek], { now: MON }).currentStreakWeeks).toBe(2);
    expect(hasMowInCurrentWeek([lastWeek, thisWeek], MON)).toBe(true);
  });
});

describe('deriveStats - leaf cleanups (D-096)', () => {
  const leaf = (startISO: string, durationSeconds = 1800): StatsMow => ({
    ...mow(startISO, durationSeconds),
    job: 'leaf_cleanup',
  });

  it('a leaf cleanup keeps the week streak alive', () => {
    // Mows two and three weeks back, leaf cleanups last week and this week.
    const s = deriveStats(
      [
        mow('2026-06-30T10:00:00Z'),
        mow('2026-07-07T10:00:00Z'),
        leaf('2026-07-14T10:00:00Z'),
        leaf('2026-07-21T10:00:00Z'),
      ],
      { now: NOW },
    );
    expect(s.currentStreakWeeks).toBe(4);
    expect(s.longestStreakWeeks).toBe(4);
  });

  it('without the leaf cleanups the same log has a lapsed streak', () => {
    const s = deriveStats([mow('2026-06-30T10:00:00Z'), mow('2026-07-07T10:00:00Z')], {
      now: NOW,
    });
    expect(s.currentStreakWeeks).toBe(0);
  });

  it('fills the current-week ring on its own', () => {
    expect(hasMowInCurrentWeek([leaf('2026-07-21T10:00:00Z')], NOW)).toBe(true);
  });

  it('counts toward hours, not toward the mow count', () => {
    const s = deriveStats(
      [mow('2026-07-20T10:00:00Z', 3600), leaf('2026-07-21T10:00:00Z', 1800)],
      { now: NOW },
    );
    expect(s.lifetimeMows).toBe(1);
    expect(s.lifetimeHours).toBeCloseTo(1.5, 10);
  });

  it('stays out of area mowed and pace (its minutes do not dilute sq ft/min)', () => {
    const s = deriveStats(
      [mow('2026-07-20T10:00:00Z', 3000), leaf('2026-07-21T10:00:00Z', 6000)],
      { now: NOW, areaSqFt: 5000 },
    );
    expect(s.lifetimeAreaSqFt).toBe(5000); // one mow, not two sessions
    expect(s.sqFtPerMinute).toBeCloseTo(100, 10); // 5000 / 50 min of mowing
  });

  it('does not unlock or skew the cadence averages', () => {
    // Two mows plus two leaf cleanups: still below the 3-mow gate.
    const gated = deriveStats(
      [
        mow('2026-07-06T10:00:00Z'),
        mow('2026-07-13T10:00:00Z'),
        leaf('2026-07-20T10:00:00Z'),
        leaf('2026-07-21T10:00:00Z'),
      ],
      { now: NOW },
    );
    expect(gated.avgDaysBetweenMows).toBeNull();
    expect(gated.avgMowsPerWeek30d).toBeNull();

    // Three weekly mows: 7 days apart, whatever leaf cleanups sit between them.
    const s = deriveStats(
      [
        mow('2026-07-06T10:00:00Z'),
        leaf('2026-07-08T10:00:00Z'),
        mow('2026-07-13T10:00:00Z'),
        leaf('2026-07-15T10:00:00Z'),
        mow('2026-07-20T10:00:00Z'),
      ],
      { now: NOW },
    );
    expect(s.avgDaysBetweenMows).toBeCloseTo(7, 10);
    expect(s.avgMowsPerWeek30d).toBeCloseTo((3 * 7) / 30, 10);
  });

  it('ignores a height of cut or tools on a malformed leaf record', () => {
    const bad = (iso: string): StatsMow => ({
      ...leaf(iso),
      hocInches: 4,
      toolTypes: ['blower'],
    });
    const s = deriveStats(
      [bad('2026-07-06T10:00:00Z'), bad('2026-07-13T10:00:00Z'), bad('2026-07-20T10:00:00Z')],
      { now: NOW },
    );
    expect(s.averageHocInches).toBeNull();
    expect(s.mostUsedTool).toBeNull();
  });

  it('counts its captured distance', () => {
    const s = deriveStats(
      [
        { ...mow('2026-07-20T10:00:00Z'), activity: { distanceMi: 1.2 } },
        { ...leaf('2026-07-21T10:00:00Z'), activity: { distanceMi: 0.8 } },
      ],
      { now: NOW },
    );
    expect(s.lifetimeDistanceMi).toBe(2);
  });

  it('a log of only leaf cleanups: a streak and hours, zero mows, gated mow stats', () => {
    const s = deriveStats([leaf('2026-07-21T10:00:00Z', 3600)], { now: NOW, areaSqFt: 5000 });
    expect(s.lifetimeMows).toBe(0);
    expect(s.lifetimeHours).toBeCloseTo(1, 10);
    expect(s.currentStreakWeeks).toBe(1);
    expect(s.lifetimeAreaSqFt).toBe(0);
    expect(s.sqFtPerMinute).toBeNull();
  });

  it('reads a malformed job value as a mow', () => {
    const s = deriveStats([{ ...mow('2026-07-20T10:00:00Z'), job: 'leaves' }], { now: NOW });
    expect(s.lifetimeMows).toBe(1);
  });
});

describe('progress counts for the subset gates', () => {
  const at = (i: number) => 1_700_000_000_000 + i * 86_400_000;
  const m = (i: number, over: Partial<StatsMow> = {}): StatsMow => ({
    startedAt: at(i),
    endedAt: at(i) + 1_800_000,
    durationSeconds: 1800,
    ...over,
  });

  it('counts mows with a height of cut and mows with a tool, separately', () => {
    const stats = deriveStats(
      [
        m(0, { hocInches: 1, toolTypes: ['mower'] }),
        m(1, { hocInches: 0.75 }),
        m(2, { toolTypes: [] }),
        m(3),
      ],
      { now: at(4) },
    );
    expect(stats.mowsWithHoc).toBe(2);
    expect(stats.mowsWithTool).toBe(1);
    // Both stats are still gated, and the counts say how far along each is.
    expect(stats.averageHocInches).toBeNull();
    expect(stats.mostUsedTool).toBeNull();
  });

  it('are zero for an empty log and leave leaf cleanups out', () => {
    expect(deriveStats([], { now: at(0) })).toMatchObject({ mowsWithHoc: 0, mowsWithTool: 0 });
    const stats = deriveStats(
      [m(0, { job: 'leaf_cleanup', hocInches: 1, toolTypes: ['mower'] })],
      { now: at(1) },
    );
    expect(stats).toMatchObject({ mowsWithHoc: 0, mowsWithTool: 0 });
  });

  it('reach the threshold exactly when the stat unlocks', () => {
    const stats = deriveStats(
      [0, 1, 2].map((i) => m(i, { hocInches: 1, toolTypes: ['mower'] })),
      { now: at(3) },
    );
    expect(stats.mowsWithHoc).toBe(MIN_MOWS_FOR_AVG_HOC);
    expect(stats.mowsWithTool).toBe(MIN_MOWS_FOR_MOST_USED_TOOL);
    expect(stats.averageHocInches).toBe(1);
    expect(stats.mostUsedTool).not.toBeNull();
  });
});
