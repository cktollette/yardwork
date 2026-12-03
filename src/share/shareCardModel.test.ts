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

describe('buildShareCardModel', () => {
  const withWeatherTools = mow({
    toolTypes: ['mower', 'trimmer'],
    weather: { tempF: 72, condition: 'Clear', humidity: 40, capturedAt: 'x' },
  });

  it('builds all fields; area is a full ring, efficiency a progress ring', () => {
    const faster = mow({ id: 'fast', durationSeconds: 900 }); // best, 2x this mow's rate
    const model = buildShareCardModel(withWeatherTools, ZONES, [withWeatherTools, faster]);

    expect(model.dateLabel).toBe('Jul 22, 2026');
    expect(model.durationLabel).toBe('30:00');
    expect(model.tempLabel).toBe('72F');
    expect(model.toolsLabel).toBe('Mower, Trimmer');
    expect(model.areaRing).toEqual({ value: '5.0k', label: 'sq ft' });
    expect(model.areaRing?.progress).toBeUndefined(); // full ring
    expect(model.efficiencyRing?.label).toBe('sq ft/min');
    expect(model.efficiencyRing?.value).toBe('167');
    expect(model.efficiencyRing?.progress).toBeCloseTo(0.5, 6); // this mow is half the best
  });

  it('this-mow-is-best: efficiency renders a full ring (progress 1)', () => {
    const slower = mow({ id: 'slow', durationSeconds: 3600 }); // half this mow's rate
    // Pass the list that INCLUDES this mow; this mow is the fastest.
    const model = buildShareCardModel(withWeatherTools, ZONES, [withWeatherTools, slower]);
    expect(model.efficiencyRing?.progress).toBe(1);
  });

  it('omits tools when none were recorded', () => {
    expect(buildShareCardModel(mow({ toolTypes: undefined }), ZONES, [mow()]).toolsLabel).toBeNull();
    expect(buildShareCardModel(mow({ toolTypes: [] }), ZONES, [mow()]).toolsLabel).toBeNull();
  });

  it('omits temperature when there is no weather', () => {
    expect(buildShareCardModel(mow({ weather: undefined }), ZONES, [mow()]).tempLabel).toBeNull();
  });

  it('carries the stored after photo as backgroundPhotoUri, else null', () => {
    const uri = 'file:///app/mow-photos/after.jpg'; // app-owned, EXIF-stripped slot
    expect(
      buildShareCardModel(mow({ afterPhotoUri: uri }), ZONES, [mow()]).backgroundPhotoUri,
    ).toBe(uri);
    expect(buildShareCardModel(mow(), ZONES, [mow()]).backgroundPhotoUri).toBeNull();
  });

  it('omits BOTH rings when there is no lawn area', () => {
    const model = buildShareCardModel(withWeatherTools, [], [withWeatherTools]);
    expect(model.areaRing).toBeNull();
    expect(model.efficiencyRing).toBeNull();
    // The rest of the card still builds.
    expect(model.dateLabel).toBe('Jul 22, 2026');
    expect(model.durationLabel).toBe('30:00');
  });

  it('minimum mow (no tools, no weather, no area): only date and duration', () => {
    const bare = mow({ toolTypes: undefined, weather: undefined });
    const model = buildShareCardModel(bare, [], [bare]);
    expect(model).toEqual({
      dateLabel: 'Jul 22, 2026',
      durationLabel: '30:00',
      tempLabel: null,
      toolsLabel: null,
      areaRing: null,
      efficiencyRing: null,
      backgroundPhotoUri: null,
    });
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

  it('the share card names the job and methods, keeps the area, and drops the pace ring', () => {
    const model = buildShareCardModel(
      leaf({ leafMethods: ['sweeper', 'blower'], toolTypes: ['mower'] }),
      ZONES,
      [mow({ id: 'other' })],
    );
    expect(model.toolsLabel).toBe('Leaf cleanup - Sweeper, Blower');
    expect(model.areaRing).not.toBeNull();
    expect(model.efficiencyRing).toBeNull();
  });

  it('a mow next to a faster-looking leaf cleanup still gets a full efficiency ring', () => {
    const m = mow();
    const model = buildShareCardModel(m, ZONES, [m, leaf({ id: 'leaf', durationSeconds: 60 })]);
    expect(model.efficiencyRing?.progress).toBe(1);
  });
});
