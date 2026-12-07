import {
  bestPaceYetSqFtPerMinute,
  bestSqFtPerMinute,
  buildShareCardModel,
  perMowSqFtPerMinute,
} from './shareCardModel';
import type { Mow, Zone } from '../mow/models';

const ZONES = [
  { id: 'z1', areaSqFt: 3000 },
  { id: 'z2', areaSqFt: 2000 },
] as Zone[]; // 5000 sq ft total

function mow(over: Partial<Mow> = {}): Mow {
  return {
    id: 'm1',
    startedAt: Date.parse('2026-07-22T10:00:00Z'),
    endedAt: Date.parse('2026-07-22T10:30:00Z'),
    durationSeconds: 1800, // 30 min -> 5000/30 = 166.7 sq ft/min
    zoneIds: ['z1', 'z2'],
    ...over,
  } as Mow;
}

describe('perMowSqFtPerMinute / bestSqFtPerMinute', () => {
  it('computes area covered per minute, null when area or time is zero', () => {
    expect(perMowSqFtPerMinute(mow(), ZONES)).toBeCloseTo(5000 / 30, 6);
    expect(perMowSqFtPerMinute(mow({ zoneIds: [] }), ZONES)).toBeNull(); // no covered area
    expect(perMowSqFtPerMinute(mow({ durationSeconds: 0 }), ZONES)).toBeNull();
  });

  it('takes the best rate, and includes whichever mows are passed', () => {
    const slow = mow({ id: 'slow', durationSeconds: 3600 }); // 5000/60 = 83.3
    const fast = mow({ id: 'fast', durationSeconds: 900 }); // 5000/15 = 333.3
    expect(bestSqFtPerMinute([slow, fast], ZONES)).toBeCloseTo(5000 / 15, 6);
    expect(bestSqFtPerMinute([], ZONES)).toBeNull();
  });
});

const SQUARE = [
  [-96.8, 32.8],
  [-96.7999, 32.8],
  [-96.7999, 32.8001],
  [-96.8, 32.8001],
] as Zone['vertices'];
const DRAWN = [
  { id: 'z1', areaSqFt: 3000, vertices: SQUARE },
  { id: 'z2', areaSqFt: 2000, vertices: SQUARE.map(([x, y]) => [x + 0.0002, y]) },
] as Zone[];

const WEATHER = { tempF: 72, condition: 'Clear', humidity: 40, capturedAt: 'x' };
const ACTIVITY = { steps: 3200, distanceMi: 1.618, source: 'healthkit' } as Mow['activity'];
const ascii = (model: object) => !/[^\x00-\x7F]/.test(JSON.stringify(model));

describe('buildShareCardModel: a mow', () => {
  it('MOW TIME over the duration; sq ft, sq ft/min, temp; tools in the footer', () => {
    const model = buildShareCardModel(
      mow({ toolTypes: ['mower', 'trimmer'], weather: WEATHER }),
      ZONES,
    );
    expect(model.sheetTitle).toBe('Share mow');
    expect(model.dateLabel).toBe('Jul 22, 2026');
    expect(model.eyebrow).toBe('MOW TIME');
    expect(model.heroValue).toBe('30:00');
    expect(model.heroUnit).toBeNull();
    expect(model.stats).toEqual([
      { value: '5,000', label: 'sq ft' },
      { value: '167', label: 'sq ft/min' },
      { value: '72F', label: 'temp' },
    ]);
    expect(model.footerLabel).toBe('Mower, Trimmer');
    expect(ascii(model)).toBe(true);
  });

  it('shows full numbers with thousands separators, not compact ones', () => {
    const big = [{ id: 'z1', areaSqFt: 12_400 }] as Zone[];
    const model = buildShareCardModel(mow({ zoneIds: ['z1'], durationSeconds: 3600 }), big);
    expect(model.stats[0]).toEqual({ value: '12,400', label: 'sq ft' });
    expect(model.stats[1]).toEqual({ value: '207', label: 'sq ft/min' });
  });

  it('a duration over an hour reads H:MM:SS', () => {
    expect(buildShareCardModel(mow({ durationSeconds: 3738 }), ZONES).heroValue).toBe('1:02:18');
  });

  it('omits each cell with no data and the rest close up', () => {
    expect(buildShareCardModel(mow(), ZONES).stats.map((c) => c.label)).toEqual([
      'sq ft',
      'sq ft/min',
    ]);
    expect(
      buildShareCardModel(mow({ zoneIds: [], weather: WEATHER }), ZONES).stats.map((c) => c.label),
    ).toEqual(['temp']);
  });

  it('minimum mow (no tools, no weather, no area): no cells, no footer label, no art', () => {
    const model = buildShareCardModel(mow({ zoneIds: [] }), ZONES);
    expect(model.stats).toEqual([]);
    expect(model.footerLabel).toBeNull();
    expect(model.artZones).toEqual([]);
    expect(model.heroValue).toBe('30:00');
  });

  it('reads malformed stored tools without throwing, and drops unknown ones', () => {
    const garbage = buildShareCardModel(
      mow({ toolTypes: 'garbage' as unknown as Mow['toolTypes'] }),
      DRAWN,
    );
    expect(garbage.footerLabel).toBeNull();
    const mixed = buildShareCardModel(
      mow({ toolTypes: ['mower', 'flamethrower'] as unknown as Mow['toolTypes'] }),
      DRAWN,
    );
    expect(mixed.footerLabel).toBe('Mower');
  });

  it('never shows miles on a mow, even with activity', () => {
    const model = buildShareCardModel(mow({ activity: ACTIVITY }), ZONES);
    expect(model.stats.map((c) => c.label)).not.toContain('miles');
  });

  it('carries the stored after photo as backgroundPhotoUri, else null', () => {
    expect(buildShareCardModel(mow({ afterPhotoUri: 'file:///after.jpg' }), ZONES).backgroundPhotoUri)
      .toBe('file:///after.jpg');
    expect(buildShareCardModel(mow(), ZONES).backgroundPhotoUri).toBeNull();
  });

  it('art is the covered zones that can be drawn; absent zoneIds is the whole lawn', () => {
    expect(buildShareCardModel(mow({ zoneIds: ['z2'] }), DRAWN).artZones.map((z) => z.id)).toEqual([
      'z2',
    ]);
    expect(
      buildShareCardModel(mow({ zoneIds: undefined }), DRAWN).artZones.map((z) => z.id),
    ).toEqual(['z1', 'z2']);
    // Zones with no usable vertices are left out of the art (stats still count them).
    const model = buildShareCardModel(mow(), ZONES);
    expect(model.artZones).toEqual([]);
    expect(model.stats[0].label).toBe('sq ft');
  });
});

describe('bestPaceYetSqFtPerMinute', () => {
  // 5000 sq ft whole lawn: 60 min -> 83.3, 50 min -> 100, 40 min -> 125.
  const earlier = [
    mow({ id: 'e1', durationSeconds: 3600 }),
    mow({ id: 'e2', durationSeconds: 3000 }),
    mow({ id: 'e3', durationSeconds: 2400 }),
  ];

  it('returns this mow\'s rate when it strictly beats at least 3 other rated mows', () => {
    const fast = mow({ id: 'new', durationSeconds: 1800 }); // 166.7
    expect(bestPaceYetSqFtPerMinute(fast, ZONES, [fast, ...earlier])).toBeCloseTo(5000 / 30, 6);
  });

  it('is null with fewer than 3 other rated mows, however fast', () => {
    const fast = mow({ id: 'new', durationSeconds: 600 });
    expect(bestPaceYetSqFtPerMinute(fast, ZONES, [fast, ...earlier.slice(0, 2)])).toBeNull();
    expect(bestPaceYetSqFtPerMinute(fast, ZONES, [fast])).toBeNull();
  });

  it('does not count mows without a computable rate toward the 3', () => {
    const fast = mow({ id: 'new', durationSeconds: 600 });
    const unrated = mow({ id: 'e3', zoneIds: [] }); // covered nothing
    expect(
      bestPaceYetSqFtPerMinute(fast, ZONES, [fast, earlier[0], earlier[1], unrated]),
    ).toBeNull();
  });

  it('is null on a tie: equal is not a new best', () => {
    const tie = mow({ id: 'new', durationSeconds: 2400 }); // 125, same as e3
    expect(bestPaceYetSqFtPerMinute(tie, ZONES, [tie, ...earlier])).toBeNull();
  });

  it('is null when a slower mow than the best', () => {
    const slow = mow({ id: 'new', durationSeconds: 2700 });
    expect(bestPaceYetSqFtPerMinute(slow, ZONES, [slow, ...earlier])).toBeNull();
  });

  it('is null with no lawn drawn', () => {
    const fast = mow({ id: 'new', durationSeconds: 600, zoneIds: undefined });
    const history = earlier.map((m) => ({ ...m, zoneIds: undefined }));
    expect(bestPaceYetSqFtPerMinute(fast, [], [fast, ...history])).toBeNull();
  });

  it('a mis-tap short mow never earns a best, however fast its rate', () => {
    const misTap = mow({ id: 'new', durationSeconds: 179 }); // under the 180s confirm floor
    expect(bestPaceYetSqFtPerMinute(misTap, ZONES, [misTap, ...earlier])).toBeNull();
    const atFloor = mow({ id: 'new', durationSeconds: 180 });
    expect(bestPaceYetSqFtPerMinute(atFloor, ZONES, [atFloor, ...earlier])).not.toBeNull();
  });

  it('leaves short mows out of the rated mows it compares against', () => {
    const fast = mow({ id: 'new', durationSeconds: 1800 }); // 166.7
    const misTap = mow({ id: 'tap', durationSeconds: 60 }); // 5000/min, not a real pace
    // The mis-tap neither blocks the best...
    expect(bestPaceYetSqFtPerMinute(fast, ZONES, [fast, misTap, ...earlier])).toBeCloseTo(5000 / 30, 6);
    // ...nor counts toward the 3 rated mows.
    expect(
      bestPaceYetSqFtPerMinute(fast, ZONES, [fast, misTap, earlier[0], earlier[1]]),
    ).toBeNull();
  });

  it('never compares the mow against itself', () => {
    const fast = mow({ id: 'new', durationSeconds: 1800 });
    // Passing the mow in the history (as screens do) must not make it tie itself.
    expect(bestPaceYetSqFtPerMinute(fast, ZONES, [...earlier, fast])).not.toBeNull();
  });
});

describe('leaf cleanups (D-096)', () => {
  const leaf = (over: Partial<Mow> = {}) => mow({ job: 'leaf_cleanup', ...over });

  it('has no mowing pace, whatever its area and time', () => {
    expect(perMowSqFtPerMinute(leaf(), ZONES)).toBeNull();
  });

  it('never earns a best pace and never sets the bar for one', () => {
    const rated = ['a', 'b', 'c'].map((id) => mow({ id, durationSeconds: 3000 })); // 100/min
    // A very fast leaf cleanup is not a best.
    const fastLeaf = leaf({ id: 'leaf', durationSeconds: 600 });
    expect(bestPaceYetSqFtPerMinute(fastLeaf, ZONES, [...rated, fastLeaf])).toBeNull();
    // And it does not block a mow that beats every other MOW.
    const best = mow({ id: 'best', durationSeconds: 1500 }); // 200/min
    expect(bestPaceYetSqFtPerMinute(best, ZONES, [...rated, fastLeaf, best])).toBeCloseTo(200, 6);
    // Nor does it count toward the three rated mows a best needs.
    expect(
      bestPaceYetSqFtPerMinute(best, ZONES, [rated[0], rated[1], fastLeaf, best]),
    ).toBeNull();
  });

});

describe('buildShareCardModel: a leaf cleanup (D-096, D-100)', () => {
  const leaf = (over: Partial<Mow> = {}) => mow({ job: 'leaf_cleanup', ...over });

  it('with bags: LEAVES BAGGED over the count; time, miles, temp; methods', () => {
    const model = buildShareCardModel(
      leaf({
        clippingBags: 4,
        leafMethods: ['blower', 'mulching_mower'],
        toolTypes: ['mower'],
        activity: ACTIVITY,
        weather: WEATHER,
      }),
      ZONES,
    );
    expect(model.sheetTitle).toBe('Share leaf cleanup');
    expect(model.eyebrow).toBe('LEAVES BAGGED');
    expect(model.heroValue).toBe('4');
    expect(model.heroUnit).toBe('bags');
    expect(model.stats).toEqual([
      { value: '30:00', label: 'time' },
      { value: '1.62', label: 'miles' },
      { value: '72F', label: 'temp' },
    ]);
    expect(model.footerLabel).toBe('Blower, Mulching mower');
    expect(ascii(model)).toBe(true);
  });

  it('one bag reads bag', () => {
    const model = buildShareCardModel(leaf({ clippingBags: 1 }), ZONES);
    expect(model.heroValue).toBe('1');
    expect(model.heroUnit).toBe('bag');
  });

  it('with no bags (or 0 bags, or malformed): LEAF CLEANUP TIME over the duration; sq ft, miles, temp', () => {
    for (const clippingBags of [undefined, 0, Number.NaN, 'four' as unknown as number]) {
      const model = buildShareCardModel(
        leaf({ clippingBags, activity: ACTIVITY, weather: WEATHER }),
        ZONES,
      );
      expect(model.eyebrow).toBe('LEAF CLEANUP TIME');
      expect(model.heroValue).toBe('30:00');
      expect(model.heroUnit).toBeNull();
      expect(model.stats).toEqual([
        { value: '5,000', label: 'sq ft' },
        { value: '1.62', label: 'miles' },
        { value: '72F', label: 'temp' },
      ]);
    }
  });

  it('never shows sq ft/min, and shows sq ft only when no bags were logged', () => {
    const withBags = buildShareCardModel(leaf({ clippingBags: 2 }), ZONES);
    expect(withBags.stats.map((c) => c.label)).toEqual(['time']);
    const noBags = buildShareCardModel(leaf(), ZONES);
    expect(noBags.stats.map((c) => c.label)).toEqual(['sq ft']);
  });

  it('a leaf cleanup with no method has no footer label; tools are never shown', () => {
    expect(buildShareCardModel(leaf({ toolTypes: ['mower'] }), ZONES).footerLabel).toBeNull();
  });

  it('keeps the art: it is the lawn the work was done on', () => {
    expect(buildShareCardModel(leaf({ clippingBags: 3 }), DRAWN).artZones).toHaveLength(2);
  });
});
