import { addDays } from '../growth/growth';
import type { DailyTemperature } from '../weather/DailyTemperatureService';
import {
  CHECK_DONE_LABELS,
  CHECKLIST_IDS,
  checksOf,
  computeChecklist,
  hoursSinceCheck,
  type ChecklistMow,
} from './checklist';

/** Jest runs in America/Chicago; a local noon keeps every mow on its day. */
function noon(day: string): number {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d, 12).getTime();
}

const TODAY = '2026-06-15';
const NOW = noon(TODAY);
/** 78/58 F: a mean of 68 F, the cool-season optimum, so every day is 1 growing day. */
function idealDays(from = '2026-05-01', to = '2026-06-30'): DailyTemperature[] {
  const days: DailyTemperature[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) days.push({ date: d, highF: 78, lowF: 58 });
  return days;
}
const FESCUE = [{ areaSqFt: 5000, grassType: 'Fescue' }];
const HOUR = 3600;

/** Mows on the given days before today (newest first), one hour each by default. */
function mowsDaysAgo(ago: number[], durationSeconds = HOUR): ChecklistMow[] {
  return ago.map((n) => ({ startedAt: noon(addDays(TODAY, -n)), durationSeconds }));
}

function run(overrides: Partial<Parameters<typeof computeChecklist>[0]> = {}) {
  return computeChecklist({
    now: NOW,
    mows: [],
    zones: FESCUE,
    days: idealDays(),
    fetchedAt: NOW - 3600_000,
    hocInches: 3,
    equipment: [],
    max: 3,
    ...overrides,
  });
}
const ids = (items: { id: string }[]) => items.map((i) => i.id);

beforeEach(() => {
  jest.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

describe('rule 1, raise_deck', () => {
  // Intervals of 4 growing days: the usual is 4, so 6 since the last mow is 1.5x.
  const longGap = mowsDaysAgo([6, 10, 14, 18]);

  it('fires at 1.5 times the usual and raises the set height by half an inch', () => {
    expect(run({ mows: longGap })).toEqual([
      {
        id: 'raise_deck',
        title: 'Raise to 3.5" for this cut',
        reason: 'It has grown a lot since Jun 9. Cutting more than a third stresses the grass.',
        hocTo: 3.5,
      },
    ]);
  });

  it('stays quiet just under 1.5 times the usual', () => {
    expect(run({ mows: mowsDaysAgo([5, 9, 13, 17]) })).toEqual([]);
  });

  it('with no height of cut set it asks for a notch and sets nothing', () => {
    for (const hocInches of [undefined, null]) {
      const [item] = run({ mows: longGap, hocInches });
      expect(item.title).toBe('Raise the deck a notch for this cut');
      expect(item).not.toHaveProperty('hocTo');
    }
  });

  it('caps the raise at 4.5, and stays quiet with the deck already at 4.5', () => {
    expect(run({ mows: longGap, hocInches: 4.25 })[0]).toEqual(
      expect.objectContaining({ title: 'Raise to 4.5" for this cut', hocTo: 4.5 }),
    );
    expect(run({ mows: longGap, hocInches: 4.5 })).toEqual([]);
  });

  it('is quiet with no usual, no weather, or no classed grass type', () => {
    expect(run({ mows: mowsDaysAgo([6, 10]) })).toEqual([]);
    expect(run({ mows: longGap, days: null })).toEqual([]);
    expect(run({ mows: longGap, zones: [{ areaSqFt: 1, grassType: 'Other' }] })).toEqual([]);
    expect(run({ mows: longGap, zones: [] })).toEqual([]);
  });
});

describe('rule 2, heat_hoc', () => {
  const hot = (highF: number) =>
    idealDays().map((d) => (d.date === TODAY ? { ...d, highF } : d));

  it('fires for a cool-season lawn cut below 3.5 on a 90 F day', () => {
    expect(run({ days: hot(90) })).toEqual([
      {
        id: 'heat_hoc',
        title: 'Mow at 3.5" in this heat',
        reason: 'Fescue holds up to heat better when it is left tall.',
        hocTo: 3.5,
      },
    ]);
  });

  it('names the largest classed zone grass type', () => {
    const zones = [
      { areaSqFt: 9000, grassType: 'Other' },
      { areaSqFt: 400, grassType: 'Fescue' },
      { areaSqFt: 3000, grassType: 'Kentucky Bluegrass' },
    ];
    expect(run({ days: hot(95), zones })[0].reason).toBe(
      'Kentucky Bluegrass holds up to heat better when it is left tall.',
    );
  });

  it('is quiet under 90 F, at 3.5 or taller, with no height, warm grass, or no today', () => {
    expect(run({ days: hot(89.9) })).toEqual([]);
    expect(run({ days: hot(95), hocInches: 3.5 })).toEqual([]);
    expect(run({ days: hot(95), hocInches: undefined })).toEqual([]);
    expect(run({ days: hot(95), zones: [{ areaSqFt: 1, grassType: 'Bermuda' }] })).toEqual([]);
    expect(run({ days: hot(95).filter((d) => d.date !== TODAY) })).toEqual([]);
  });

  it('rules 2 and 3 stay quiet on a cache fetched before today', () => {
    const days = hot(95).map((d) =>
      d.date === TODAY ? { ...d, rainIn: 1 } : d.date === addDays(TODAY, -1) ? { ...d, rainIn: 1 } : d,
    );
    expect(ids(run({ days }))).toEqual(['heat_hoc', 'wet_grass']);
    const yesterdayEvening = noon(addDays(TODAY, -1)) + 8 * 3600_000;
    expect(run({ days, fetchedAt: yesterdayEvening })).toEqual([]);
    expect(run({ days, fetchedAt: null })).toEqual([]);
  });

  it('never shows beside raise_deck', () => {
    // A 95/41 F day still means 68 F, so it is a full growing day.
    const days = hot(95).map((d) => (d.date === TODAY ? { ...d, lowF: 41 } : d));
    const items = run({ days, mows: mowsDaysAgo([6, 10, 14, 18]) });
    expect(ids(items)).toEqual(['raise_deck']);
  });
});

describe('rule 3, wet_grass', () => {
  const rainy = (yesterday: number | undefined, today: number | undefined) =>
    idealDays().map((d) =>
      d.date === TODAY
        ? { ...d, ...(today !== undefined ? { rainIn: today } : {}) }
        : d.date === addDays(TODAY, -1)
          ? { ...d, ...(yesterday !== undefined ? { rainIn: yesterday } : {}) }
          : d,
    );

  it('fires at 0.25 in since yesterday', () => {
    expect(run({ days: rainy(0.2, 0.4) })).toEqual([
      {
        id: 'wet_grass',
        title: 'Expect wet clippings',
        reason: '0.6 in of rain since yesterday. Bag or side-discharge, and watch for ruts.',
      },
    ]);
    expect(ids(run({ days: rainy(0.25, 0) }))).toEqual(['wet_grass']);
  });

  it('is quiet under 0.25 in, or when either day has no rain amount', () => {
    expect(run({ days: rainy(0.1, 0.14) })).toEqual([]);
    expect(run({ days: rainy(undefined, 1) })).toEqual([]);
    expect(run({ days: rainy(1, undefined) })).toEqual([]);
    expect(run({ days: null })).toEqual([]);
  });
});

describe('rules 4 and 5, recurring upkeep', () => {
  const GAS = [{ type: 'mower', powerSource: 'gas' }];

  it('sharpen_blade fires at 20 mowing hours since logging started', () => {
    const mows = mowsDaysAgo([1, 2, 3, 4], 5 * HOUR);
    expect(run({ mows, days: null })).toEqual([
      {
        id: 'sharpen_blade',
        title: 'Sharpen the mower blade',
        reason: '20 hours of mowing since you started logging.',
      },
    ]);
    expect(run({ mows: mowsDaysAgo([1, 2, 3, 4], 5 * HOUR - 1), days: null })).toEqual([]);
  });

  it('counts from the newest mow where it was checked, that mow included', () => {
    const mows: ChecklistMow[] = [
      ...mowsDaysAgo([1, 2, 3], 6 * HOUR),
      { startedAt: noon(addDays(TODAY, -4)), durationSeconds: 3 * HOUR, checks: ['sharpen_blade'] },
      ...mowsDaysAgo([5, 6, 7, 8], 10 * HOUR),
    ];
    expect(run({ mows, days: null })[0].reason).toBe(
      '21 hours of mowing since the last sharpening.',
    );
    expect(hoursSinceCheck(mows, 'sharpen_blade')).toEqual({ hours: 21, everChecked: true });
  });

  it('counts mows only: leaf cleanups and pre-emergents add no hours', () => {
    const mows: ChecklistMow[] = [
      ...mowsDaysAgo([1, 2, 3], 6 * HOUR),
      { startedAt: noon(addDays(TODAY, -4)), durationSeconds: 5 * HOUR, job: 'leaf_cleanup' },
      { startedAt: noon(addDays(TODAY, -5)), durationSeconds: 5 * HOUR, job: 'pre_emergent' },
    ];
    expect(run({ mows, days: null })).toEqual([]);
  });

  it('change_oil needs a gas mower and 50 hours', () => {
    const mows = mowsDaysAgo([1, 2, 3, 4, 5], 10 * HOUR);
    const withOil = run({ mows, days: null, equipment: GAS });
    expect(ids(withOil)).toEqual(['sharpen_blade', 'change_oil']);
    expect(withOil[1]).toEqual({
      id: 'change_oil',
      title: 'Change the mower oil',
      reason: '50 hours of mowing since you started logging.',
    });
    expect(ids(run({ mows, days: null, equipment: [{ type: 'mower', powerSource: 'battery' }] })))
      .toEqual(['sharpen_blade']);
    expect(ids(run({ mows, days: null, equipment: [{ type: 'blower', powerSource: 'gas' }] })))
      .toEqual(['sharpen_blade']);
    const checked = [{ ...mows[0], checks: ['change_oil'] }, ...mows.slice(1)];
    expect(ids(run({ mows: checked, days: null, equipment: GAS }))).toEqual(['sharpen_blade']);
  });

  it('no mows: both quiet', () => {
    expect(run({ mows: [], days: null, equipment: GAS })).toEqual([]);
  });
});

describe('priority and cap', () => {
  const everything = () => {
    const days = idealDays().map((d) =>
      d.date === TODAY ? { ...d, rainIn: 0.5 } : d.date === addDays(TODAY, -1) ? { ...d, rainIn: 0 } : d,
    );
    return {
      days,
      mows: mowsDaysAgo([6, 10, 14, 18, 22, 26], 10 * HOUR),
      equipment: [{ type: 'mower', powerSource: 'gas' }],
    };
  };

  it('keeps rule order and stops at the cap', () => {
    expect(ids(run({ ...everything(), max: 5 }))).toEqual([
      'raise_deck',
      'wet_grass',
      'sharpen_blade',
      'change_oil',
    ]);
    expect(ids(run({ ...everything(), max: 3 }))).toEqual(['raise_deck', 'wet_grass', 'sharpen_blade']);
    expect(ids(run({ ...everything(), max: 2 }))).toEqual(['raise_deck', 'wet_grass']);
  });
});

describe('checksOf', () => {
  it('keeps known ids in rule order, deduped; drops the rest', () => {
    expect(checksOf({ checks: ['change_oil', 'fertilize', 'raise_deck', 'change_oil', 3] })).toEqual([
      'raise_deck',
      'change_oil',
    ]);
    expect(checksOf({})).toEqual([]);
    expect(checksOf({ checks: 'raise_deck' })).toEqual([]);
    expect(checksOf({ checks: null })).toEqual([]);
  });

  it('has a past-tense Done label for every id', () => {
    expect(CHECKLIST_IDS.map((id) => CHECK_DONE_LABELS[id])).toEqual([
      'Raised deck',
      'Mowed tall for heat',
      'Wet clippings',
      'Sharpened blade',
      'Changed oil',
    ]);
  });
});
