import { buildMowDetailModel } from './mowDetailModel';
import type { Mow, Position, Zone } from './models';

function mow(overrides: Partial<Mow> = {}): Mow {
  const startedAt = new Date(2026, 10, 28, 9, 14).getTime(); // Sat Nov 28 2026, 9:14 local
  return {
    id: 'mow-1',
    propertyId: 'prop-1',
    startedAt,
    endedAt: startedAt + 2538 * 1000,
    durationSeconds: 2538, // 42:18
    ...overrides,
  };
}

const ring = (lon: number): Position[] => [
  [lon, 33],
  [lon + 0.0002, 33],
  [lon + 0.0002, 33.0002],
  [lon, 33.0002],
];
const FRONT: Zone = { id: 'front', name: 'Front', vertices: ring(-97), areaSqFt: 4100 };
const BACK: Zone = { id: 'back', name: 'Back', vertices: ring(-96.9995), areaSqFt: 2118 };
const TWO = [FRONT, BACK];
const WEATHER = { tempF: 58, condition: 'Clear', humidity: 40, capturedAt: 'x' };
const ACTIVITY = { steps: 3412, distanceMi: 1.62, capturedAt: 'x' };

describe('buildMowDetailModel', () => {
  it('builds the full read view for a mow with everything', () => {
    const model = buildMowDetailModel(
      mow({
        hocInches: 0.75,
        clippingBags: 2,
        weather: WEATHER,
        activity: ACTIVITY,
        toolTypes: ['mower', 'trimmer'],
        notes: 'Dropped a notch to 0.75.',
        beforePhotoUri: 'file:///b.jpg',
        afterPhotoUri: 'file:///a.jpg',
      }),
      TWO,
    );
    expect(model.title).toBe('Nov 28, 2026');
    expect(model.noun).toBe('mow');
    expect(model.eyebrow).toBe('MOW TIME');
    expect(model.duration).toBe('42:18');
    expect(model.startedLine).toBe('Saturday - started 9:14 AM');
    expect(model.lawnCells).toEqual([
      { value: '6,218', label: 'sq ft' },
      { value: '147', label: 'sq ft/min' }, // 6218 / 42.3
      { value: '0.75"', label: 'height of cut' },
    ]);
    expect(model.effortCells).toEqual([
      { value: '3,412', label: 'steps' },
      { value: '1.62', label: 'miles' },
      { value: 2, label: 'bags' },
    ]);
    expect(model.weather).toBe('58F - Clear');
    expect(model.zones).toBe('Front, Back');
    expect(model.toolsLabel).toBe('Tools');
    expect(model.tools).toEqual(['Mow', 'Trim']);
    expect(model.notes).toBe('Dropped a notch to 0.75.');
    expect(model.hasDetails).toBe(true);
    expect(model.beforePhotoUri).toBe('file:///b.jpg');
    expect(model.afterPhotoUri).toBe('file:///a.jpg');
    expect(model.shareLabel).toBe('Share mow');
  });

  it('a bare mow with no lawn has no cells, no details, and no art', () => {
    const model = buildMowDetailModel(mow(), []);
    expect(model.lawnCells).toEqual([]);
    expect(model.effortCells).toEqual([]);
    expect(model.weather).toBeNull();
    expect(model.zones).toBeNull();
    expect(model.tools).toEqual([]);
    expect(model.notes).toBeNull();
    expect(model.hasDetails).toBe(false);
    expect(model.artZones).toEqual([]);
    expect(model.artCaption).toBeNull();
    expect(model.beforePhotoUri).toBeNull();
    expect(model.afterPhotoUri).toBeNull();
  });

  it('active calories from Health sit after miles and before bags', () => {
    const model = buildMowDetailModel(
      mow({ activity: { ...ACTIVITY, activeEnergyKcal: 1286.4 }, clippingBags: 2 }),
      [],
    );
    expect(model.effortCells).toEqual([
      { value: '3,412', label: 'steps' },
      { value: '1.62', label: 'miles' },
      { value: '1,286', label: 'cal', a11yLabel: '1,286 calories' },
      { value: 2, label: 'bags' },
    ]);
  });

  it('one calorie is singular to VoiceOver; a leaf cleanup shows calories too', () => {
    const one = buildMowDetailModel(mow({ activity: { ...ACTIVITY, activeEnergyKcal: 1 } }), []);
    expect(one.effortCells[2]).toEqual({ value: '1', label: 'cal', a11yLabel: '1 calorie' });
    const leaf = buildMowDetailModel(
      mow({ job: 'leaf_cleanup', activity: { ...ACTIVITY, activeEnergyKcal: 300 }, clippingBags: 4 }),
      [],
    );
    expect(leaf.effortCells.map((c) => c.label)).toEqual(['steps', 'miles', 'cal', 'bags']);
  });

  it('no, zero or malformed calories show no cell', () => {
    for (const activeEnergyKcal of [undefined, 0, 0.3, -5, NaN, 'lots' as never]) {
      const model = buildMowDetailModel(mow({ activity: { ...ACTIVITY, activeEnergyKcal } }), []);
      expect(model.effortCells.map((c) => c.label)).toEqual(['steps', 'miles']);
    }
  });

  it('a recorded zero bags is a value, and one bag is singular', () => {
    expect(buildMowDetailModel(mow({ clippingBags: 0 }), []).effortCells).toEqual([
      { value: 0, label: 'bags' },
    ]);
    expect(buildMowDetailModel(mow({ clippingBags: 1 }), []).effortCells).toEqual([
      { value: 1, label: 'bag' },
    ]);
  });

  describe('zones and lawn art', () => {
    it('whole lawn on a multi-zone lawn names every zone', () => {
      const model = buildMowDetailModel(mow(), TWO);
      expect(model.zones).toBe('Front, Back');
      expect(model.artZones).toEqual(TWO);
      expect(model.artCaption).toBe('Whole lawn - Front, Back');
    });

    it('a subset shows only what was covered', () => {
      const model = buildMowDetailModel(mow({ zoneIds: ['back'] }), TWO);
      expect(model.zones).toBe('Back');
      expect(model.artZones).toEqual([BACK]);
      expect(model.artCaption).toBe('Back');
      expect(model.lawnCells[0]).toEqual({ value: '2,118', label: 'sq ft' });
    });

    it('a one-zone lawn drops the Zones row and captions the art "Whole lawn"', () => {
      const model = buildMowDetailModel(mow(), [FRONT]);
      expect(model.zones).toBeNull();
      expect(model.artCaption).toBe('Whole lawn');
    });

    it('drops a covered zone that has since been deleted', () => {
      const model = buildMowDetailModel(mow({ zoneIds: ['front', 'gone'] }), TWO);
      expect(model.zones).toBe('Front');
      expect(model.artZones).toEqual([FRONT]);
    });

    it('every covered zone deleted: no row, no art, no area', () => {
      const model = buildMowDetailModel(mow({ zoneIds: ['gone'] }), TWO);
      expect(model.zones).toBeNull();
      expect(model.artZones).toEqual([]);
      expect(model.artCaption).toBeNull();
      expect(model.lawnCells).toEqual([]);
    });

    it('leaves a zone with no usable outline out of the art', () => {
      const flat: Zone = { id: 'flat', name: 'Strip', vertices: [[-97, 33]], areaSqFt: 100 };
      const model = buildMowDetailModel(mow(), [FRONT, flat]);
      expect(model.artZones).toEqual([FRONT]);
      // The caption still says what the mow covered.
      expect(model.artCaption).toBe('Whole lawn - Front, Strip');
    });
  });

  describe('leaf cleanup', () => {
    const leaf = mow({
      job: 'leaf_cleanup',
      leafMethods: ['blower', 'sweeper'],
      clippingBags: 6,
      // A malformed record that still carries a mow's fields.
      hocInches: 2.5,
      toolTypes: ['mower'],
    });

    it('is named, shows its methods, and has no pace or height of cut', () => {
      const model = buildMowDetailModel(leaf, TWO);
      expect(model.noun).toBe('leaf cleanup');
      expect(model.eyebrow).toBe('LEAF CLEANUP TIME');
      expect(model.shareLabel).toBe('Share leaf cleanup');
      expect(model.lawnCells).toEqual([{ value: '6,218', label: 'sq ft' }]);
      expect(model.toolsLabel).toBe('Method');
      expect(model.tools).toEqual(['Sweeper', 'Blower']);
      expect(model.effortCells).toEqual([{ value: 6, label: 'bags' }]);
    });
  });

  it('tolerates malformed stored values by dropping them', () => {
    const model = buildMowDetailModel(
      mow({
        hocInches: NaN,
        clippingBags: 'two' as never,
        weather: { ...WEATHER, tempF: undefined as never },
        activity: { steps: NaN, distanceMi: 'far' as never, capturedAt: 'x' },
        notes: '  ',
      }),
      TWO,
    );
    expect(model.lawnCells.map((c) => c.label)).toEqual(['sq ft', 'sq ft/min']);
    expect(model.effortCells).toEqual([]);
    expect(model.weather).toBeNull();
    expect(model.notes).toBeNull();
  });

  it('shows the temperature alone when the condition is missing', () => {
    const model = buildMowDetailModel(
      mow({ weather: { ...WEATHER, condition: '' } }),
      [],
    );
    expect(model.weather).toBe('58F');
  });
});

describe('buildMowDetailModel - Done row (D-117)', () => {
  it('lists the checked items past tense, in rule order, and counts as a detail', () => {
    const model = buildMowDetailModel(mow({ checks: ['change_oil', 'raise_deck'] }), []);
    expect(model.done).toEqual(['Raised deck', 'Changed oil']);
    expect(model.hasDetails).toBe(true);
  });

  it('no checks, or only unknown ones: no row', () => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    expect(buildMowDetailModel(mow(), []).done).toEqual([]);
    const odd = buildMowDetailModel(mow({ checks: ['fertilize'] as never }), []);
    expect(odd.done).toEqual([]);
    expect(odd.hasDetails).toBe(false);
    jest.restoreAllMocks();
  });
});
