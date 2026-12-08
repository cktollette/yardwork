import type { Mow, Zone } from '../mow/models';
import {
  deriveSeasonRecap,
  recapArea,
  recapSpan,
  recapSummary,
  recapTime,
  recapYear,
} from './seasonRecap';

const at = (y: number, m: number, d: number, h = 9, min = 0) => new Date(y, m - 1, d, h, min).getTime();

let n = 0;
function session(startedAt: number, over: Partial<Mow> = {}): Mow {
  n += 1;
  const durationSeconds = over.durationSeconds ?? 3600;
  return {
    id: `s${n}`,
    startedAt,
    endedAt: startedAt + durationSeconds * 1000,
    durationSeconds,
    ...over,
  } as Mow;
}

const ZONES = [{ id: 'z1', areaSqFt: 6200 }] as Zone[];

describe('recapYear: the season window (local time)', () => {
  it('is none through Nov 30 23:59 and this year from Dec 1 00:00', () => {
    expect(recapYear(at(2026, 11, 30, 23, 59))).toBeNull();
    expect(recapYear(at(2026, 12, 1, 0, 0))).toBe(2026);
    expect(recapYear(at(2026, 12, 31, 23, 59))).toBe(2026);
  });

  it('is last year from Jan 1 through the last day of February, none from Mar 1', () => {
    expect(recapYear(at(2027, 1, 1, 0, 0))).toBe(2026);
    expect(recapYear(at(2027, 2, 28, 23, 59))).toBe(2026);
    expect(recapYear(at(2028, 2, 29, 23, 59))).toBe(2027); // leap year
    expect(recapYear(at(2027, 3, 1, 0, 0))).toBeNull();
    expect(recapYear(at(2026, 6, 15))).toBeNull();
  });
});

describe('deriveSeasonRecap', () => {
  const DEC = at(2026, 12, 7);

  it('is null outside the window, whatever the log', () => {
    expect(deriveSeasonRecap([session(at(2026, 6, 1))], ZONES, at(2026, 11, 30, 23, 59))).toBeNull();
    expect(deriveSeasonRecap([session(at(2026, 6, 1))], ZONES, at(2027, 3, 1, 0, 0))).toBeNull();
  });

  it('is null with no mow in the season, and for leaf cleanups only', () => {
    expect(deriveSeasonRecap([], ZONES, DEC)).toBeNull();
    expect(deriveSeasonRecap([session(at(2025, 6, 1))], ZONES, DEC)).toBeNull();
    expect(
      deriveSeasonRecap([session(at(2026, 11, 1), { job: 'leaf_cleanup' })], ZONES, DEC),
    ).toBeNull();
  });

  it('counts only sessions inside the calendar year (local), at both edges', () => {
    const log = [
      session(at(2025, 12, 31, 23, 59)), // last season
      session(at(2026, 1, 1, 0, 0)),
      session(at(2026, 12, 31, 23, 59)),
      session(at(2027, 1, 1, 0, 0)), // next season
    ];
    const recap = deriveSeasonRecap(log, ZONES, at(2027, 1, 15));
    expect(recap?.year).toBe(2026);
    expect(recap?.mows).toBe(2);
    expect(recap?.firstMowAt).toBe(at(2026, 1, 1, 0, 0));
    expect(recap?.lastMowAt).toBe(at(2026, 12, 31, 23, 59));
  });

  it('leaf cleanups count toward hours and the streak, not mows, sq ft, or the dates', () => {
    const log = [
      session(at(2026, 3, 16), { zoneIds: ['z1'], durationSeconds: 1800 }), // Mon
      session(at(2026, 3, 23), { job: 'leaf_cleanup', zoneIds: ['z1'], durationSeconds: 1800 }),
      session(at(2026, 3, 30), { zoneIds: ['z1'], durationSeconds: 1800 }),
      session(at(2026, 11, 20), { job: 'leaf_cleanup', durationSeconds: 1800 }),
    ];
    const recap = deriveSeasonRecap(log, ZONES, DEC)!;
    expect(recap.mows).toBe(2);
    expect(recap.hours).toBeCloseTo(2, 6);
    expect(recap.sqFtMowed).toBe(12_400);
    expect(recap.longestStreakWeeks).toBe(3);
    expect(recap.firstMowAt).toBe(at(2026, 3, 16));
    expect(recap.lastMowAt).toBe(at(2026, 3, 30));
  });

  it('a run that started last December counts only its in-season weeks', () => {
    const log = [
      session(at(2025, 12, 15)),
      session(at(2025, 12, 22)),
      session(at(2026, 1, 7)),
      session(at(2026, 1, 14)),
    ];
    expect(deriveSeasonRecap(log, ZONES, DEC)?.longestStreakWeeks).toBe(2);
  });

  it('drops malformed stored sessions instead of reading NaN', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const log = [
      session(at(2026, 5, 1), { durationSeconds: 1800 }),
      session(at(2026, 5, 8), { durationSeconds: undefined as unknown as number }),
      session(Number.NaN),
      session('soon' as unknown as number),
    ];
    const recap = deriveSeasonRecap(log, ZONES, DEC)!;
    expect(recap.mows).toBe(1);
    expect(recap.hours).toBeCloseTo(0.5, 6);
    expect(Number.isFinite(recap.hours)).toBe(true);
    warn.mockRestore();
  });

  it('sq ft is null without a lawn drawn', () => {
    expect(deriveSeasonRecap([session(at(2026, 5, 1))], [], DEC)?.sqFtMowed).toBeNull();
  });
});

describe('recap formatting', () => {
  it('time: one decimal of hours, whole minutes under an hour', () => {
    expect(recapTime(42.5)).toEqual({ value: '42.5', label: 'hours' });
    expect(recapTime(1)).toEqual({ value: '1.0', label: 'hours' });
    expect(recapTime(0.8)).toEqual({ value: '48', label: 'minutes' });
    expect(recapTime(0.6)).toEqual({ value: '36', label: 'minutes' });
    expect(recapTime(1 / 60)).toEqual({ value: '1', label: 'minute' });
    // 59.9 minutes rounds to an hour: it reads as hours, never `60 minutes`.
    expect(recapTime(59.9 / 60)).toEqual({ value: '1.0', label: 'hours' });
  });

  it('area: full number below 1,000,000, compact from there', () => {
    expect(recapArea(186_000)).toBe('186,000');
    expect(recapArea(999_999)).toBe('999,999');
    expect(recapArea(1_000_000)).toBe('1.0M');
    expect(recapArea(1_240_000)).toBe('1.2M');
  });

  it('summary and span', () => {
    const base = {
      year: 2026,
      mows: 18,
      hours: 42.5,
      sqFtMowed: 186_000,
      longestStreakWeeks: 9,
      firstMowAt: at(2026, 3, 14),
      lastMowAt: at(2026, 11, 30),
    };
    expect(recapSummary(base)).toBe('18 mows - 42.5 hours');
    expect(recapSummary({ ...base, mows: 1, hours: 0.6 })).toBe('1 mow - 36 minutes');
    expect(recapSpan(base)).toBe('Mar 14 - Nov 30');
    expect(recapSpan({ ...base, lastMowAt: at(2026, 3, 14, 17) })).toBe('Mar 14');
  });
});
