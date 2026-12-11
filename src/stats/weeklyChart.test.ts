import { isoWeekIndex } from './deriveStats';
import {
  barHeights,
  CHART_WEEKS,
  formatWeekMinutes,
  formatWeekStart,
  weeklyMinutes,
  type ChartWeek,
} from './weeklyChart';

const DAY = 86_400_000;
// Friday 2026-12-04, noon local. Its ISO week starts Monday 2026-11-30.
const NOW = new Date(2026, 11, 4, 12).getTime();
const session = (startedAt: number, minutes: number) => ({
  startedAt,
  durationSeconds: minutes * 60,
});

describe('weeklyMinutes', () => {
  it('returns twelve weeks, oldest first, ending with the current week', () => {
    const weeks = weeklyMinutes([], NOW);
    expect(CHART_WEEKS).toBe(12);
    expect(weeks).toHaveLength(12);
    expect(weeks.map((w) => w.current)).toEqual([...Array(11).fill(false), true]);
    expect(weeks[11].weekIndex).toBe(isoWeekIndex(NOW));
    expect(weeks.map((w) => w.weekIndex)).toEqual(
      Array.from({ length: 12 }, (_, i) => isoWeekIndex(NOW) - 11 + i),
    );
    expect(weeks.every((w) => w.minutes === 0)).toBe(true);
  });

  it("each week's start is its local Monday at 00:00, in the week the streak uses", () => {
    const weeks = weeklyMinutes([], NOW);
    expect(weeks[11].startMs).toBe(new Date(2026, 10, 30).getTime());
    expect(weeks[0].startMs).toBe(new Date(2026, 8, 14).getTime());
    weeks.forEach((w, i) => {
      const d = new Date(w.startMs);
      expect([d.getDay(), d.getHours(), d.getMinutes()]).toEqual([1, 0, 0]);
      expect(isoWeekIndex(w.startMs)).toBe(w.weekIndex);
      if (i > 0) expect(isoWeekIndex(w.startMs - 1)).toBe(w.weekIndex - 1);
    });
  });

  it('sums the minutes of every session that started in a week', () => {
    const weeks = weeklyMinutes(
      [session(NOW, 42), session(NOW - DAY, 18), session(NOW - 7 * DAY, 30)],
      NOW,
    );
    expect(weeks[11].minutes).toBe(60);
    expect(weeks[10].minutes).toBe(30);
    expect(weeks[9].minutes).toBe(0);
  });

  it('splits weeks at Monday 00:00 local', () => {
    const monday = new Date(2026, 10, 30).getTime();
    const weeks = weeklyMinutes([session(monday, 10), session(monday - 1, 20)], NOW);
    expect(weeks[11].minutes).toBe(10);
    expect(weeks[10].minutes).toBe(20);
  });

  it('counts a leaf cleanup like the streak does: the week is not empty', () => {
    const weeks = weeklyMinutes(
      [{ ...session(NOW - 14 * DAY, 25), job: 'leaf_cleanup' } as never],
      NOW,
    );
    expect(weeks[9].minutes).toBe(25);
  });

  it('ignores sessions older than the window and any dated after this week', () => {
    const weeks = weeklyMinutes([session(NOW - 12 * 7 * DAY, 50), session(NOW + 7 * DAY, 50)], NOW);
    expect(weeks.every((w) => w.minutes === 0)).toBe(true);
  });

  it('tolerates malformed records: no throw, nothing added, negatives clamp to zero', () => {
    const weeks = weeklyMinutes(
      [
        { startedAt: Number.NaN, durationSeconds: 600 },
        { startedAt: NOW, durationSeconds: Number.NaN },
        { startedAt: NOW, durationSeconds: -600 },
        { startedAt: NOW, durationSeconds: undefined as unknown as number },
      ],
      NOW,
    );
    expect(weeks[11].minutes).toBe(0);
  });
});

describe('chart labels', () => {
  it('formats a week start as short month and day, read in local time', () => {
    expect(formatWeekStart(new Date(2026, 8, 14).getTime())).toBe('Sep 14');
    expect(formatWeekStart(new Date(2027, 0, 4).getTime())).toBe('Jan 4');
  });

  it('formats whole minutes and never a negative or NaN', () => {
    expect(formatWeekMinutes(41.6)).toBe('42 min');
    expect(formatWeekMinutes(0)).toBe('0 min');
    expect(formatWeekMinutes(125)).toBe('125 min');
    expect(formatWeekMinutes(-3)).toBe('0 min');
    expect(formatWeekMinutes(Number.NaN)).toBe('0 min');
  });
});

describe('barHeights', () => {
  const weeks = (minutes: number[]): ChartWeek[] =>
    minutes.map((m, i) => ({ weekIndex: i, startMs: 0, minutes: m, current: i === minutes.length - 1 }));

  it('the busiest week fills the chart and the rest scale to it', () => {
    expect(barHeights(weeks([50, 100, 25]), 96, 6)).toEqual([48, 96, 24]);
  });

  it('an empty week is 0 and a tiny one still gets the minimum bar', () => {
    expect(barHeights(weeks([0, 100, 1]), 96, 6)).toEqual([0, 96, 6]);
  });

  it('all empty is all zero (no division by zero)', () => {
    expect(barHeights(weeks([0, 0, 0]), 96, 6)).toEqual([0, 0, 0]);
  });
});
