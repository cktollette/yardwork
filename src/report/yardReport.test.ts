import { addDays, GP_CONSTANTS, localDayKey, type GrowthZone } from '../growth/growth';
import type { DailyTemperature } from '../weather/DailyTemperatureService';
import {
  cardLine,
  clippingsLine,
  deriveYardReport,
  gapSpan,
  inHomeCardDays,
  paceText,
  reportGapLine,
  reportHeadline,
  reportMonthOf,
  thirdRuleText,
  type ReportSession,
} from './yardReport';

// Thursday 2026-12-03, noon local: the report month is November 2026.
const NOW = new Date(2026, 11, 3, 12).getTime();
const COOL: GrowthZone[] = [{ areaSqFt: 6000, grassType: 'Fescue' }];
const NONE: GrowthZone[] = [{ areaSqFt: 6000 }];

/** A local time on a day of 2026 (month 0-based). */
const at = (month: number, day: number, hour = 9) => new Date(2026, month, day, hour).getTime();

let seq = 0;
function mow(month: number, day: number, extra: Partial<ReportSession> = {}): ReportSession {
  seq += 1;
  return {
    id: `m${seq}`,
    startedAt: at(month, day),
    durationSeconds: 3600,
    ...extra,
  };
}

/** Every day a full growing day (mean 68 F, the cool-season optimum). */
function fullDays(from = '2026-08-01', to = '2026-12-18', perDay?: (day: string) => number) {
  const out: DailyTemperature[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const mean = perDay ? perDay(d) : 68;
    out.push({ date: d, highF: mean + 10, lowF: mean - 10 });
  }
  return out;
}
const DAYS = fullDays();
// A mean temperature whose growth potential is exactly 0.5 for cool grass.
const { optimumC, variance } = GP_CONSTANTS.cool;
const HALF_DAY_MEAN_F = 32 + (9 / 5) * (optimumC - variance * Math.sqrt(2 * Math.LN2));

/** October every 7 days (a usual of 7), then the given November mows. */
function withOctober(november: ReportSession[]): ReportSession[] {
  return [mow(9, 3), mow(9, 10), mow(9, 17), mow(9, 24), mow(9, 31), ...november];
}

function report(
  sessions: ReportSession[],
  opts: { zones?: typeof COOL; days?: DailyTemperature[]; now?: number } = {},
) {
  return deriveYardReport({
    sessions,
    zones: opts.zones ?? COOL,
    days: opts.days ?? DAYS,
    now: opts.now ?? NOW,
  });
}

describe('which month gets a report', () => {
  it('the previous calendar month; the Home card runs the 1st to the 10th', () => {
    expect(reportMonthOf(NOW)).toMatchObject({
      year: 2026,
      month: 10,
      label: 'November',
      key: '2026-11',
    });
    expect(reportMonthOf(new Date(2027, 0, 15).getTime())).toMatchObject({
      key: '2026-12',
    });
    const m = reportMonthOf(NOW);
    expect(m.start).toBe(new Date(2026, 10, 1).getTime());
    expect(m.end).toBe(new Date(2026, 11, 1).getTime() - 1);
    expect(inHomeCardDays(new Date(2026, 11, 1, 0, 0).getTime())).toBe(true);
    expect(inHomeCardDays(new Date(2026, 11, 10, 23, 59).getTime())).toBe(true);
    expect(inHomeCardDays(new Date(2026, 11, 11, 0, 0).getTime())).toBe(false);
  });

  it('qualifies at 2 mows and not at 1; leaf cleanups and pre-emergents never count', () => {
    expect(report([mow(10, 2)])).toBeNull();
    expect(
      report([
        mow(10, 2),
        mow(10, 9, { job: 'leaf_cleanup' }),
        mow(10, 16, { job: 'pre_emergent' }),
      ]),
    ).toBeNull();
    expect(report([mow(10, 2), mow(10, 9)])?.mowCount).toBe(2);
    // The month's edges, local: Nov 1 00:00 and Nov 30 23:59 are in; Dec 1 is not.
    const edges = [
      {
        id: 'a',
        startedAt: new Date(2026, 10, 1, 0, 0).getTime(),
        durationSeconds: 60,
      },
      {
        id: 'b',
        startedAt: new Date(2026, 10, 30, 23, 59).getTime(),
        durationSeconds: 60,
      },
    ];
    expect(report(edges)?.mowCount).toBe(2);
    expect(
      report([
        edges[0],
        {
          id: 'c',
          startedAt: new Date(2026, 11, 1).getTime(),
          durationSeconds: 60,
        },
      ]),
    ).toBeNull();
  });
});

describe('A. mows and pace', () => {
  it('pairs the first November mow with the last October one, and averages the gaps', () => {
    const r = report(withOctober([mow(10, 5), mow(10, 10), mow(10, 15), mow(10, 20)]))!;
    expect(r.intervals[0]).toMatchObject({
      fromAt: at(9, 31),
      toAt: at(10, 5),
      days: 5,
    });
    expect(r.intervals).toHaveLength(4);
    expect(reportHeadline(r)).toBe('4 mows - every 5 days');
    expect(reportGapLine(r)).toBe('Every 5 days on average');
  });

  it('two mows read as days apart; a mean under 1.5 reads as daily', () => {
    const two = report([mow(10, 3), mow(10, 12)])!;
    expect(reportHeadline(two)).toBe('2 mows - 9 days apart');
    expect(reportGapLine(two)).toBe('9 days apart');
    const daily = report([mow(10, 1), mow(10, 2), mow(10, 3), mow(10, 4)])!;
    expect(reportHeadline(daily)).toBe('4 mows - daily');
    expect(reportGapLine(daily)).toBe('Daily on average');
  });

  it('the usual is computed as of the month end, so December mows do not move it', () => {
    const base = withOctober([mow(10, 7), mow(10, 14)]);
    const later = [...base, mow(11, 1), mow(11, 2)];
    expect(report(base)!.usual).toBe(7);
    expect(report(later)!.usual).toBe(7);
  });

  it('the pace line: within 15 percent is on pace, either side of it slower or quicker', () => {
    // A usual of 7: 8.05 is +15 percent (on pace), 9 slower, 5 quicker.
    expect(paceText(report(withOctober([mow(10, 7), mow(10, 14)]))!.pace)).toBe(
      'On your usual pace',
    );
    const slow = report(withOctober([mow(10, 9), mow(10, 18)]))!;
    expect(paceText(slow.pace)).toBe('Slower than your usual - 9.0 growing days vs 7.0');
    const quick = report(withOctober([mow(10, 5), mow(10, 10)]))!;
    expect(paceText(quick.pace)).toBe('Quicker than your usual - 5.0 growing days vs 7.0');
    // The edges: 8 of 7 (+14 percent) and 6 of 7 (-14 percent) stay on pace.
    expect(report(withOctober([mow(10, 8), mow(10, 16)]))!.pace).toEqual({
      kind: 'onPace',
    });
    expect(report(withOctober([mow(10, 6), mow(10, 12)]))!.pace).toEqual({
      kind: 'onPace',
    });
  });

  it('learning, no grass type, and no weather', () => {
    const learning = report([mow(10, 3), mow(10, 10)])!;
    expect(learning.pace).toEqual({ kind: 'learning', done: 1, left: 2 });
    expect(paceText(learning.pace)).toBe('Log 2 more mows to learn your pace');
    expect(report([mow(10, 3), mow(10, 10)], { zones: NONE })!.pace).toEqual({
      kind: 'noGrassType',
    });
    // A usual from weather ending in October, and no November weather: no line.
    const octOnly = fullDays('2026-08-01', '2026-10-31');
    expect(report(withOctober([mow(10, 7), mow(10, 14)]), { days: octOnly })!.pace).toEqual({
      kind: 'none',
    });
  });
});

describe('B. longest gap', () => {
  it('the gap with the most growing days, its span, and the 1.5x edge with and without an HOC', () => {
    const over = report(withOctober([mow(10, 3), mow(10, 14, { hocInches: 3 })]))!;
    expect(over.longestGap).toMatchObject({
      days: 11,
      grown: 11,
      overThird: true,
    });
    expect(gapSpan(over.longestGap)).toBe('Nov 3 to Nov 14');
    expect(thirdRuleText(over.longestGap)).toBe(
      '11.0 growing days - 1.6x your usual. At 3" that likely took off more than a third.',
    );
    // 10.5 is exactly 1.5x a usual of 7: it fires. No HOC: the short sentence.
    const halfDay = fullDays('2026-08-01', '2026-12-18', (d) =>
      d === '2026-11-14' ? HALF_DAY_MEAN_F : 68,
    );
    const edge = report(withOctober([mow(10, 3), mow(10, 14)]), {
      days: halfDay,
    })!;
    expect(edge.longestGap.grown).toBeCloseTo(10.5, 6);
    expect(edge.longestGap.overThird).toBe(true);
    expect(thirdRuleText(edge.longestGap)).toMatch(
      /- 1\.5x your usual\. That likely took off more than a third\.$/,
    );
    // Under 1.5x.
    const within = report(withOctober([mow(10, 7), mow(10, 14)]))!;
    expect(thirdRuleText(within.longestGap)).toBe('7.0 growing days - within your usual pace.');
  });

  it('a same-day pair has no growing days, so it never wins on 0 days without weather', () => {
    const r = report([mow(10, 3), mow(10, 14), mow(10, 14)], { days: [] })!;
    expect(r.intervals.map((v) => v.grown)).toEqual([null, null]);
    expect(r.longestGap.days).toBe(11);
    const w = report(withOctober([mow(10, 7), mow(10, 7), mow(10, 14)]))!;
    expect(w.intervals.map((v) => v.grown)).toEqual([7, null, 7]);
    expect(w.pace).toEqual({ kind: 'onPace' });
  });

  it('with no growing days anywhere, the most calendar days and no line', () => {
    const r = report([mow(10, 3), mow(10, 5), mow(10, 15)], { zones: NONE })!;
    expect(r.longestGap).toMatchObject({
      days: 10,
      grown: null,
      overThird: null,
    });
    expect(thirdRuleText(r.longestGap)).toBeNull();
  });
});

describe('C. clippings', () => {
  it('gates at 2 short and 2 long; a recorded 0 counts', () => {
    // A usual of 7. Short (under 7) and long (7 or more) gaps with bags.
    const gated = report(
      withOctober([
        mow(10, 5, { clippingBags: 0 }),
        mow(10, 15, { clippingBags: 3 }),
        mow(10, 20, { clippingBags: 1 }),
      ]),
    )!;
    expect(gated.clippings).toEqual({ kind: 'gated', short: 2, long: 1 });
    const ready = report(
      withOctober([
        mow(10, 5, { clippingBags: 0 }),
        mow(10, 15, { clippingBags: 3 }),
        mow(10, 20, { clippingBags: 1 }),
        mow(10, 29, { clippingBags: 4 }),
      ]),
    )!;
    expect(ready.clippings).toEqual({ kind: 'ready', short: 0.5, long: 3.5 });
    expect(clippingsLine({ short: 0.5, long: 3.5 })).toBe('Long gaps filled 3.0 more bags a mow.');
    expect(clippingsLine({ short: 2, long: 2.04 })).toBe('Gap length did not change your bags.');
  });

  it('reads the 8 weeks ending at the month end, not later', () => {
    // October bags (inside the window) count; December bags do not.
    const sessions = [
      mow(9, 3),
      mow(9, 10, { clippingBags: 3 }),
      mow(9, 17, { clippingBags: 3 }),
      mow(9, 20, { clippingBags: 1 }),
      mow(9, 31),
      mow(10, 3, { clippingBags: 1 }),
      mow(10, 10),
      mow(11, 1, { clippingBags: 1 }),
      mow(11, 2, { clippingBags: 1 }),
    ];
    const r = report(sessions)!;
    expect(r.clippings).toMatchObject({ kind: 'ready', short: 1, long: 3 });
    // Before the window (Aug), no count.
    const early = report([mow(7, 1), mow(7, 3, { clippingBags: 1 }), mow(10, 1), mow(10, 8)])!;
    expect(early.clippings).toMatchObject({ kind: 'learning' });
  });
});

describe('D. height of cut', () => {
  it('the biggest drop, with the 0.25 and two-thirds edges', () => {
    const scalp = report([
      mow(9, 31, { hocInches: 3.5 }),
      mow(10, 6, { hocInches: 3.5 }),
      mow(10, 12, { hocInches: 2.25 }),
    ])!;
    expect(scalp.hoc).toEqual({
      kind: 'drop',
      from: 3.5,
      to: 2.25,
      at: at(10, 12),
      scalp: true,
    });
    expect(cardLine(scalp, true)).toBe('Height dropped 3.5" to 2.25" on Nov 12');
    // 3 to 2 is exactly two thirds: a scalp risk.
    expect(report([mow(10, 1, { hocInches: 3 }), mow(10, 8, { hocInches: 2 })])!.hoc).toMatchObject(
      { scalp: true },
    );
    // 3 to 2.25: gradual.
    expect(
      report([mow(10, 1, { hocInches: 3 }), mow(10, 8, { hocInches: 2.25 })])!.hoc,
    ).toMatchObject({ scalp: false });
    // 0.25 counts; less does not.
    expect(
      report([mow(10, 1, { hocInches: 3 }), mow(10, 8, { hocInches: 2.75 })])!.hoc,
    ).toMatchObject({ kind: 'drop' });
    expect(report([mow(10, 1, { hocInches: 3 }), mow(10, 8, { hocInches: 3.25 })])!.hoc).toEqual({
      kind: 'steady',
      hocInches: 3.25,
    });
  });

  it('steady takes the most frequent height, ties the latest; under 2 heights is gated', () => {
    const steady = report([
      mow(10, 1, { hocInches: 3 }),
      mow(10, 8, { hocInches: 3 }),
      mow(10, 15, { hocInches: 3.5 }),
    ])!;
    expect(steady.hoc).toEqual({ kind: 'steady', hocInches: 3 });
    const tie = report([mow(10, 1, { hocInches: 3 }), mow(10, 8, { hocInches: 3.5 })])!;
    expect(tie.hoc).toEqual({ kind: 'steady', hocInches: 3.5 });
    // A mow without a height between two that have one does not hide the drop.
    expect(
      report([mow(10, 1, { hocInches: 3 }), mow(10, 8), mow(10, 15, { hocInches: 2 })])!.hoc,
    ).toMatchObject({ kind: 'drop', from: 3, to: 2, scalp: true });
    expect(report([mow(10, 1, { hocInches: 3 }), mow(10, 8)])!.hoc).toEqual({
      kind: 'gated',
    });
    // The mow before the month counts toward the 2.
    expect(
      report([mow(9, 25, { hocInches: 3 }), mow(10, 1), mow(10, 8, { hocInches: 3 })])!.hoc,
    ).toEqual({
      kind: 'steady',
      hocInches: 3,
    });
  });
});

describe('E. last 8 weeks and season so far', () => {
  it('8 local weeks ending with the week of the month end; season stops at the month end', () => {
    const sessions = [
      mow(0, 10, { durationSeconds: 1800 }),
      mow(10, 3),
      mow(10, 30, { durationSeconds: 5400 }),
      mow(10, 20, { job: 'leaf_cleanup', durationSeconds: 1800 }),
      mow(11, 2),
      {
        id: 'last-year',
        startedAt: new Date(2025, 10, 3).getTime(),
        durationSeconds: 3600,
      },
    ];
    const r = report(sessions)!;
    expect(r.weeks).toHaveLength(8);
    // The last week holds Nov 30 (a Monday) and the 90 minute mow; Dec 2 is after the month.
    expect(localDayKey(r.weeks[7].startMs)).toBe('2026-11-30');
    expect(r.weeks[7].minutes).toBe(90);
    expect(r.seasonMows).toBe(3);
    expect(r.seasonHours).toBeCloseTo(3.5);
    expect(cardLine(r, true)).toBe('Season so far: 3 mows - 3.5 hours');
  });
});

describe('the Home card line', () => {
  it('a broken 1/3 rule first, then a scalp; the weather line waits for the weather', () => {
    const r = report(withOctober([mow(10, 3, { hocInches: 3.5 }), mow(10, 14, { hocInches: 2 })]))!;
    expect(cardLine(r, true)).toBe('Longest gap: 11 days, likely more than a third');
    expect(cardLine(r, false)).toBe('Height dropped 3.5" to 2" on Nov 14');
  });
});
