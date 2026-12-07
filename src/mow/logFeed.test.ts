import { buildLogCard, groupMowsByMonth, monthCountLabel } from './logFeed';
import type { Mow } from './models';

const local = (y: number, m: number, d: number, h = 9, min = 14) =>
  new Date(y, m, d, h, min).getTime();

function mow(overrides: Partial<Mow> = {}): Mow {
  const startedAt = local(2026, 10, 28); // Sat Nov 28 2026, 9:14 local
  return {
    id: 'mow-1',
    propertyId: 'prop-1',
    startedAt,
    endedAt: startedAt + 2538 * 1000,
    durationSeconds: 2538,
    ...overrides,
  };
}

const ZONES = [
  { id: 'front', areaSqFt: 4100 },
  { id: 'back', areaSqFt: 2100 },
];
const WEATHER = { tempF: 58, condition: 'Clear', humidity: 40, capturedAt: 'x' };
const ACTIVITY = { steps: 3412, distanceMi: 1.62, capturedAt: 'x' };

describe('monthCountLabel', () => {
  const leaf = mow({ job: 'leaf_cleanup' });
  it('counts mows, singular and plural', () => {
    expect(monthCountLabel([mow()])).toBe('1 mow');
    expect(monthCountLabel([mow(), mow(), mow(), mow()])).toBe('4 mows');
  });
  it('counts a leaf cleanup on its own, never as a mow (D-096)', () => {
    expect(monthCountLabel([mow(), mow(), mow(), leaf])).toBe('3 mows - 1 leaf cleanup');
    expect(monthCountLabel([mow(), leaf, leaf])).toBe('1 mow - 2 leaf cleanups');
    expect(monthCountLabel([leaf, leaf])).toBe('2 leaf cleanups');
  });
});

describe('groupMowsByMonth', () => {
  it('returns no groups for an empty log', () => {
    expect(groupMowsByMonth([])).toEqual([]);
  });

  it('groups by local calendar month, newest month and newest session first', () => {
    const sessions = [
      mow({ id: 'oct-3', startedAt: local(2026, 9, 3) }),
      mow({ id: 'nov-28', startedAt: local(2026, 10, 28) }),
      mow({ id: 'nov-7', startedAt: local(2026, 10, 7) }),
      mow({ id: 'nov-21', startedAt: local(2026, 10, 21), job: 'leaf_cleanup' }),
    ];
    const sections = groupMowsByMonth(sessions);
    expect(sections.map((s) => s.title)).toEqual(['NOVEMBER 2026', 'OCTOBER 2026']);
    expect(sections[0].data.map((m) => m.id)).toEqual(['nov-28', 'nov-21', 'nov-7']);
    expect(sections[0].countLabel).toBe('2 mows - 1 leaf cleanup');
    expect(sections[1].countLabel).toBe('1 mow');
    // The input is not reordered.
    expect(sessions[0].id).toBe('oct-3');
  });

  it('drops a session with no usable start time instead of showing a garbage month', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const sections = groupMowsByMonth([
      mow({ id: 'ok' }),
      mow({ id: 'bad', startedAt: NaN }),
      mow({ id: 'worse', startedAt: undefined as never }),
    ]);
    expect(sections).toHaveLength(1);
    expect(sections[0].data.map((m) => m.id)).toEqual(['ok']);
    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });

  it('keeps the same month of different years apart', () => {
    const sections = groupMowsByMonth([
      mow({ id: 'a', startedAt: local(2026, 10, 28) }),
      mow({ id: 'b', startedAt: local(2025, 10, 28) }),
    ]);
    expect(sections.map((s) => s.title)).toEqual(['NOVEMBER 2026', 'NOVEMBER 2025']);
    expect(new Set(sections.map((s) => s.key)).size).toBe(2);
  });

  it('splits on the local month boundary', () => {
    const sections = groupMowsByMonth([
      mow({ id: 'dec', startedAt: local(2026, 11, 1, 0, 5) }),
      mow({ id: 'nov', startedAt: local(2026, 10, 30, 23, 55) }),
    ]);
    expect(sections.map((s) => s.title)).toEqual(['DECEMBER 2026', 'NOVEMBER 2026']);
  });
});

describe('buildLogCard', () => {
  it('shows everything a full mow has, in spec order', () => {
    const card = buildLogCard(
      mow({
        hocInches: 0.75,
        weather: WEATHER,
        activity: ACTIVITY,
        toolTypes: ['mower', 'trimmer', 'edger', 'blower'],
        afterPhotoUri: 'file:///app/after.jpg',
        notes: '  Dropped a notch. No scalping on the back slope.  ',
      }),
      ZONES,
    );
    expect(card.heading).toBe('NOV 28 - SATURDAY');
    expect(card.jobLabel).toBeNull();
    expect(card.stats).toEqual([
      { value: '42:18', label: 'time' },
      { value: '6,200', label: 'sq ft' },
      { value: '1.62', label: 'miles' },
    ]);
    expect(card.photoUri).toBe('file:///app/after.jpg');
    expect(card.pills).toEqual(['0.75"', '58F', 'Mow', 'Trim', 'Edge', 'Blow']);
    expect(card.notes).toBe('Dropped a notch. No scalping on the back slope.');
    expect(card.accessibilityLabel).toBe(
      'Mow, NOV 28, SATURDAY, 42:18 time, 6,200 sq ft, 1.62 miles',
    );
  });

  it('a bare mow is time only: no stat, photo, pill, or note is invented', () => {
    const card = buildLogCard(mow(), []);
    expect(card.stats).toEqual([{ value: '42:18', label: 'time' }]);
    expect(card.photoUri).toBeNull();
    expect(card.pills).toEqual([]);
    expect(card.notes).toBeNull();
  });

  it('sq ft is the area this mow covered', () => {
    expect(buildLogCard(mow({ zoneIds: ['back'] }), ZONES).stats[1]).toEqual({
      value: '2,100',
      label: 'sq ft',
    });
    // Every covered zone since deleted: the stat is omitted, not zero.
    expect(buildLogCard(mow({ zoneIds: ['gone'] }), ZONES).stats).toHaveLength(1);
  });

  it('uses only the After photo', () => {
    expect(buildLogCard(mow({ beforePhotoUri: 'file:///app/before.jpg' }), ZONES).photoUri).toBeNull();
  });

  it('labels a leaf cleanup and shows its methods, never height of cut or tools', () => {
    const card = buildLogCard(
      mow({
        job: 'leaf_cleanup',
        leafMethods: ['sweeper', 'mulching_mower'],
        // A malformed record that still carries a mow's fields.
        hocInches: 2.5,
        toolTypes: ['mower'],
        weather: WEATHER,
      }),
      ZONES,
    );
    expect(card.jobLabel).toBe('Leaf cleanup');
    expect(card.pills).toEqual(['58F', 'Sweeper', 'Mulching mower']);
    expect(card.accessibilityLabel.startsWith('Leaf cleanup, ')).toBe(true);
  });

  describe('activity-aware middle stat (D-100)', () => {
    const leaf = (overrides: Partial<Mow> = {}) =>
      mow({ job: 'leaf_cleanup', zoneIds: ['front', 'back'], activity: ACTIVITY, ...overrides });
    const stats = (m: Mow) => buildLogCard(m, ZONES).stats;

    it('a leaf cleanup with bags shows time, bags, miles', () => {
      expect(stats(leaf({ clippingBags: 4 }))).toEqual([
        { value: '42:18', label: 'time' },
        { value: '4', label: 'bags' },
        { value: '1.62', label: 'miles' },
      ]);
    });

    it('shows bags with no lawn drawn and with no activity', () => {
      expect(buildLogCard(leaf({ clippingBags: 4 }), []).stats.map((s) => s.label)).toEqual([
        'time',
        'bags',
        'miles',
      ]);
      expect(stats(leaf({ clippingBags: 4, activity: undefined })).map((s) => s.label)).toEqual([
        'time',
        'bags',
      ]);
    });

    it('one bag is singular', () => {
      expect(stats(leaf({ clippingBags: 1 }))[1]).toEqual({ value: '1', label: 'bag' });
    });

    it('speaks the bags in the card label', () => {
      expect(buildLogCard(leaf({ clippingBags: 4 }), ZONES).accessibilityLabel).toBe(
        'Leaf cleanup, NOV 28, SATURDAY, 42:18 time, 4 bags, 1.62 miles',
      );
    });

    it('a leaf cleanup with no bags falls back to sq ft', () => {
      expect(stats(leaf()).map((s) => s.label)).toEqual(['time', 'sq ft', 'miles']);
      // A recorded zero (mulched in place) is not a stat worth showing.
      expect(stats(leaf({ clippingBags: 0 })).map((s) => s.label)).toEqual(['time', 'sq ft', 'miles']);
    });

    it('a leaf cleanup with neither bags nor area omits the stat, never a dash', () => {
      // No lawn drawn, so there is no area to fall back to.
      const card = buildLogCard(leaf(), []);
      expect(card.stats).toEqual([
        { value: '42:18', label: 'time' },
        { value: '1.62', label: 'miles' },
      ]);
    });

    it('a mow keeps sq ft even when it bagged clippings', () => {
      const card = buildLogCard(
        mow({ zoneIds: ['front', 'back'], activity: ACTIVITY, clippingBags: 3 }),
        ZONES,
      );
      expect(card.stats.map((s) => s.label)).toEqual(['time', 'sq ft', 'miles']);
    });

    it('never adds a steps stat', () => {
      expect(stats(leaf({ clippingBags: 4 })).some((s) => /step/.test(s.label))).toBe(false);
    });

    it('drops a malformed bag count and clamps an out-of-range one', () => {
      for (const bad of [NaN, Infinity, '4', null, -2]) {
        expect(stats(leaf({ clippingBags: bad as never })).map((s) => s.label)).toEqual([
          'time',
          'sq ft',
          'miles',
        ]);
      }
      expect(stats(leaf({ clippingBags: 3.6 }))[1]).toEqual({ value: '4', label: 'bags' });
      expect(stats(leaf({ clippingBags: 99 }))[1]).toEqual({ value: '20', label: 'bags' });
    });
  });

  it('tolerates malformed values by dropping them', () => {
    const card = buildLogCard(
      mow({
        hocInches: 'tall' as never,
        weather: { ...WEATHER, tempF: NaN },
        activity: { ...ACTIVITY, distanceMi: null as never },
        notes: '   ',
        afterPhotoUri: '' as never,
      }),
      ZONES,
    );
    expect(card.stats.map((s) => s.label)).toEqual(['time', 'sq ft']);
    expect(card.pills).toEqual([]);
    expect(card.notes).toBeNull();
    expect(card.photoUri).toBeNull();
  });
});
