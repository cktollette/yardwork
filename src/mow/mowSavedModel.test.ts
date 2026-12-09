import type { Mow, Zone } from './models';
import { buildMowSavedModel, mowSavedLine } from './mowSavedModel';

const DAY = 86_400_000;
const WEEK = 7 * DAY;
// A Wednesday, mid ISO week, so +/- a day stays inside the week.
const NOW = Date.parse('2026-11-25T15:00:00Z');

const ZONES = [
  { id: 'z1', name: 'Front', areaSqFt: 2100, vertices: [] },
  { id: 'z2', name: 'Back', areaSqFt: 4100, vertices: [] },
] as Zone[]; // 6,200 sq ft

function mow(over: Partial<Mow> = {}): Mow {
  return {
    id: 'new',
    propertyId: 'p1',
    startedAt: NOW - 3_600_000,
    endedAt: NOW,
    durationSeconds: 2538, // 42:18
    ...over,
  };
}

describe('mowSavedLine', () => {
  it('reads the three streak states', () => {
    expect(mowSavedLine(0)).toBe('Logged. Mow this week to start a streak.');
    expect(mowSavedLine(1)).toBe('Your streak starts now.');
    expect(mowSavedLine(2)).toBe('2 weeks in a row. Your lawn is on a run.');
    expect(mowSavedLine(12)).toBe('12 weeks in a row. Your lawn is on a run.');
  });
});

describe('buildMowSavedModel - streak and ring', () => {
  it('a first mow this week: streak 1, full ring', () => {
    const m = mow();
    const model = buildMowSavedModel(m, [m], ZONES, NOW);
    expect(model.streak).toBe(1);
    expect(model.ringFull).toBe(true);
    expect(model.line).toBe('Your streak starts now.');
  });

  it('counts consecutive weeks ending at this save', () => {
    const m = mow();
    const history = [
      m,
      mow({ id: 'a', startedAt: NOW - WEEK }),
      mow({ id: 'b', startedAt: NOW - 2 * WEEK }),
    ];
    const model = buildMowSavedModel(m, history, ZONES, NOW);
    expect(model.streak).toBe(3);
    expect(model.ringFull).toBe(true);
    expect(model.line).toBe('3 weeks in a row. Your lawn is on a run.');
  });

  it('an old-dated mow leaves the streak at 0 and the ring empty', () => {
    const old = mow({ startedAt: NOW - 5 * WEEK, endedAt: NOW - 5 * WEEK + 60_000 });
    const model = buildMowSavedModel(old, [old], ZONES, NOW);
    expect(model.streak).toBe(0);
    expect(model.ringFull).toBe(false);
    expect(model.line).toBe('Logged. Mow this week to start a streak.');
  });

  it('a mow dated last week keeps a streak alive but does not fill the ring (Home rule)', () => {
    const lastWeek = mow({ startedAt: NOW - WEEK });
    const model = buildMowSavedModel(lastWeek, [lastWeek], ZONES, NOW);
    expect(model.streak).toBe(1);
    expect(model.ringFull).toBe(false);
  });
});

describe('buildMowSavedModel - stat cells', () => {
  it('time, sq ft, and miles when everything exists', () => {
    const m = mow({ activity: { steps: 4000, distanceMi: 1.87, capturedAt: 'x' } });
    expect(buildMowSavedModel(m, [m], ZONES, NOW).cells).toEqual([
      { value: '42:18', label: 'time' },
      { value: '6,200', label: 'sq ft' },
      { value: '1.9', label: 'miles' },
    ]);
  });

  it('sq ft is the area THIS mow covered', () => {
    const m = mow({ zoneIds: ['z1'] });
    expect(buildMowSavedModel(m, [m], ZONES, NOW).cells[1]).toEqual({
      value: '2,100',
      label: 'sq ft',
    });
  });

  it('omits miles without activity (the normal case right after a save)', () => {
    const m = mow();
    expect(buildMowSavedModel(m, [m], ZONES, NOW).cells.map((c) => c.label)).toEqual([
      'time',
      'sq ft',
    ]);
  });

  it('omits sq ft with no lawn drawn, leaving a lone time cell', () => {
    const m = mow();
    expect(buildMowSavedModel(m, [m], [], NOW).cells).toEqual([{ value: '42:18', label: 'time' }]);
  });

  it('never emits an empty or placeholder value', () => {
    const m = mow();
    for (const cell of buildMowSavedModel(m, [m], [], NOW).cells) {
      expect(String(cell.value)).not.toMatch(/^(--|null|undefined|NaN)?$/);
    }
  });
});

describe('buildMowSavedModel - best pace pill', () => {
  // Whole lawn 6,200 sq ft: 62 min -> 100, 50 min -> 124, 45 min -> 137.8.
  const earlier = [
    mow({ id: 'e1', startedAt: NOW - WEEK, durationSeconds: 3720 }),
    mow({ id: 'e2', startedAt: NOW - 2 * WEEK, durationSeconds: 3000 }),
    mow({ id: 'e3', startedAt: NOW - 3 * WEEK, durationSeconds: 2700 }),
  ];

  it('labels a strictly better rate over 3 earlier rated mows', () => {
    const m = mow({ durationSeconds: 2520 }); // 42 min -> 147.6
    expect(buildMowSavedModel(m, [m, ...earlier], ZONES, NOW).bestPaceLabel).toBe(
      'Best pace yet - 148 sq ft/min',
    );
  });

  it('separates thousands in the rate, like the sq ft cell', () => {
    const m = mow({ durationSeconds: 300 }); // 5 min -> 1,240
    expect(buildMowSavedModel(m, [m, ...earlier], ZONES, NOW).bestPaceLabel).toBe(
      'Best pace yet - 1,240 sq ft/min',
    );
  });

  it('is absent for a mis-tap short mow, and a short mow in the history does not block it', () => {
    const misTap = mow({ durationSeconds: 120 });
    expect(buildMowSavedModel(misTap, [misTap, ...earlier], ZONES, NOW).bestPaceLabel).toBeNull();

    const m = mow({ durationSeconds: 2520 });
    const oldTap = mow({ id: 'tap', startedAt: NOW - 4 * WEEK, durationSeconds: 30 });
    expect(buildMowSavedModel(m, [m, oldTap, ...earlier], ZONES, NOW).bestPaceLabel).toBe(
      'Best pace yet - 148 sq ft/min',
    );
  });

  it('is absent with fewer than 3 earlier rates', () => {
    const m = mow({ durationSeconds: 600 });
    expect(buildMowSavedModel(m, [m, ...earlier.slice(0, 2)], ZONES, NOW).bestPaceLabel).toBeNull();
  });

  it('is absent on an equal rate', () => {
    const m = mow({ durationSeconds: 2700 }); // ties e3
    expect(buildMowSavedModel(m, [m, ...earlier], ZONES, NOW).bestPaceLabel).toBeNull();
  });

  it('is absent with no lawn drawn', () => {
    const m = mow({ durationSeconds: 600 });
    expect(buildMowSavedModel(m, [m, ...earlier], [], NOW).bestPaceLabel).toBeNull();
  });
});

describe('buildMowSavedModel - leaf cleanup', () => {
  it('titles the screen and the share button for the job', () => {
    const m = mow();
    expect(buildMowSavedModel(m, [m], ZONES, NOW)).toMatchObject({
      title: 'Mow saved',
      shareLabel: 'Share mow',
    });
    const leaf = mow({ job: 'leaf_cleanup' });
    expect(buildMowSavedModel(leaf, [leaf], ZONES, NOW)).toMatchObject({
      title: 'Leaf cleanup saved',
      shareLabel: 'Share leaf cleanup',
    });
  });

  it('extends the streak like a mow, with a full ring', () => {
    const leaf = mow({ job: 'leaf_cleanup' });
    const history = [leaf, mow({ id: 'a', startedAt: NOW - WEEK })];
    const model = buildMowSavedModel(leaf, history, ZONES, NOW);
    expect(model.streak).toBe(2);
    expect(model.ringFull).toBe(true);
    expect(model.line).toBe('2 weeks in a row. Your lawn is on a run.');
  });

  it('an old-dated leaf cleanup (streak 0) does not tell you to mow', () => {
    const old = mow({
      job: 'leaf_cleanup',
      startedAt: NOW - 5 * WEEK,
      endedAt: NOW - 5 * WEEK + 1,
    });
    expect(buildMowSavedModel(old, [old], ZONES, NOW).line).toBe(
      'Logged. Log a session this week to start a streak.',
    );
  });

  it("puts bags in the middle cell when logged (D-100), with the Log card's rule", () => {
    const activity = { distanceMi: 0.84 } as Mow['activity'];
    const four = mow({ job: 'leaf_cleanup', zoneIds: ['z1', 'z2'], clippingBags: 4, activity });
    expect(buildMowSavedModel(four, [four], ZONES, NOW).cells).toEqual([
      { value: '42:18', label: 'time' },
      { value: '4', label: 'bags' },
      { value: '0.8', label: 'miles' },
    ]);
    const one = mow({ job: 'leaf_cleanup', zoneIds: ['z1'], clippingBags: 1 });
    expect(buildMowSavedModel(one, [one], ZONES, NOW).cells[1]).toEqual({
      value: '1',
      label: 'bag',
    });
  });

  it('falls back to sq ft with no bags logged (none, or a mulched-in-place zero)', () => {
    for (const clippingBags of [undefined, 0]) {
      const leaf = mow({ job: 'leaf_cleanup', zoneIds: ['z1', 'z2'], clippingBags });
      expect(buildMowSavedModel(leaf, [leaf], ZONES, NOW).cells[1]).toEqual({
        value: '6,200',
        label: 'sq ft',
      });
    }
  });

  it('a mow with clippings bags still shows sq ft, not bags', () => {
    const m = mow({ zoneIds: ['z1', 'z2'], clippingBags: 3 });
    expect(buildMowSavedModel(m, [m], ZONES, NOW).cells[1]).toEqual({
      value: '6,200',
      label: 'sq ft',
    });
  });

  it('never shows a best pace', () => {
    const leaf = mow({ job: 'leaf_cleanup', durationSeconds: 600 });
    const history = [
      leaf,
      ...['a', 'b', 'c'].map((id, i) => mow({ id, startedAt: NOW - (i + 1) * WEEK })),
    ];
    expect(buildMowSavedModel(leaf, history, ZONES, NOW).bestPaceLabel).toBeNull();
  });
});
