import { mapAvailable, mapZones, zonesBounds, zonesShape } from './heroMap';

const SQUARE = {
  id: 'front',
  vertices: [
    [-97.1, 32.9],
    [-97.0, 32.9],
    [-97.0, 33.0],
  ] as [number, number][],
};

describe('mapZones', () => {
  it('keeps zones with three or more valid vertices and drops bad vertices', () => {
    const zones = mapZones([
      SQUARE,
      { id: 'line', vertices: [[-97, 32], [-96, 32]] },
      {
        id: 'mixed',
        vertices: [[-97, 32], [Number.NaN, 1], [-96, 32], [-96, 33], [200, 0]] as [number, number][],
      },
    ]);
    expect(zones.map((z) => z.id)).toEqual(['front', 'mixed']);
    expect(zones[1].vertices).toHaveLength(3);
  });
});

describe('zonesBounds', () => {
  it('spans every vertex of every zone', () => {
    const other = { id: 'back', vertices: [[-97.2, 32.8], [-97.15, 32.8], [-97.15, 32.85]] as [number, number][] };
    expect(zonesBounds([SQUARE, other])).toEqual({ ne: [-97.0, 33.0], sw: [-97.2, 32.8] });
  });

  it('is null with nothing to fit', () => {
    expect(zonesBounds([])).toBeNull();
  });
});

describe('zonesShape', () => {
  it('one closed polygon per zone, in one collection', () => {
    const shape = zonesShape([SQUARE]);
    expect(shape.features).toHaveLength(1);
    const ring = (shape.features[0].geometry as GeoJSON.Polygon).coordinates[0];
    expect(ring).toHaveLength(4);
    expect(ring[3]).toEqual(ring[0]);
  });
});

describe('mapAvailable', () => {
  const saved = process.env.EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN;
  afterEach(() => {
    process.env.EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN = saved;
  });
  it('needs a non-blank public token', () => {
    process.env.EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN = '';
    expect(mapAvailable()).toBe(false);
    process.env.EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN = '  ';
    expect(mapAvailable()).toBe(false);
    process.env.EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN = 'pk.test';
    expect(mapAvailable()).toBe(true);
  });
});
