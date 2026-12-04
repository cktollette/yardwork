import {
  hasDrawableZone,
  layoutLawnArt,
  fitBoxToView,
  shapeCenter,
  stripeLines,
  type LawnArtZone,
} from './lawnArtGeometry';
import type { Position } from '../mow/models';

// About 33 N (DFW). One degree of longitude is cos(33 deg) of a degree of latitude.
const LAT = 33;
const COS = Math.cos((LAT * Math.PI) / 180);

/** A rectangle `wLon` wide and `hLat` tall with its south-west corner at (lon, lat). */
function rect(id: string, lon: number, lat: number, wLon: number, hLat: number): LawnArtZone {
  const vertices: Position[] = [
    [lon, lat],
    [lon + wLon, lat],
    [lon + wLon, lat + hLat],
    [lon, lat + hLat],
  ];
  return { id, vertices };
}

function bounds(points: { x: number; y: number }[]) {
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  return {
    minX: Math.min(...xs),
    maxX: Math.max(...xs),
    minY: Math.min(...ys),
    maxY: Math.max(...ys),
  };
}

describe('layoutLawnArt', () => {
  it('returns nothing for no zones or zones that cannot be drawn', () => {
    expect(layoutLawnArt([], 320, 150, 12)).toEqual([]);
    expect(layoutLawnArt([{ id: 'a', vertices: [[0, 0], [1, 1]] }], 320, 150, 12)).toEqual([]);
    // Three copies of one point: no span on either axis.
    expect(
      layoutLawnArt([{ id: 'a', vertices: [[1, 1], [1, 1], [1, 1]] }], 320, 150, 12),
    ).toEqual([]);
  });

  it('fits a wide lawn to the width, inside the padding, centered vertically', () => {
    // 4x wider than tall on the ground (longitude corrected for latitude).
    const [shape] = layoutLawnArt([rect('a', -97, LAT, 0.0004 / COS, 0.0001)], 320, 150, 12);
    const b = bounds(shape.points);
    expect(b.minX).toBeCloseTo(12, 0);
    expect(b.maxX).toBeCloseTo(308, 0);
    // Uniform scale: 296 wide means 74 tall, centered in 150.
    expect(b.maxY - b.minY).toBeCloseTo(74, 0);
    expect((b.minY + b.maxY) / 2).toBeCloseTo(75, 0);
  });

  it('fits a tall lawn to the height and never distorts it', () => {
    const [shape] = layoutLawnArt([rect('a', -97, LAT, 0.0001 / COS, 0.0004)], 320, 150, 12);
    const b = bounds(shape.points);
    expect(b.minY).toBeCloseTo(12, 0);
    expect(b.maxY).toBeCloseTo(138, 0);
    // 126 tall means 31.5 wide: the 1:4 ground shape is kept.
    expect(b.maxX - b.minX).toBeCloseTo(31.5, 0);
    expect((b.minX + b.maxX) / 2).toBeCloseTo(160, 0);
  });

  it('puts north up and east right', () => {
    const [shape] = layoutLawnArt([rect('a', -97, LAT, 0.0002, 0.0002)], 320, 150, 12);
    const [sw, se, ne] = shape.points;
    expect(se.x).toBeGreaterThan(sw.x); // east is right
    expect(ne.y).toBeLessThan(se.y); // north is up (smaller y)
  });

  it('draws every zone at one shared scale, in its real position', () => {
    const big = rect('front', -97, LAT, 0.0002 / COS, 0.0002);
    // Half the size, to the east of the first.
    const small = rect('back', -97 + 0.0003 / COS, LAT, 0.0001 / COS, 0.0001);
    const shapes = layoutLawnArt([big, small], 320, 150, 12);
    expect(shapes.map((s) => s.id)).toEqual(['front', 'back']);
    const a = bounds(shapes[0].points);
    const b = bounds(shapes[1].points);
    expect((a.maxX - a.minX) / (b.maxX - b.minX)).toBeCloseTo(2, 1);
    expect(b.minX).toBeGreaterThan(a.maxX);
  });

  it('writes a closed path through every vertex', () => {
    const [shape] = layoutLawnArt([rect('a', -97, LAT, 0.0002, 0.0002)], 320, 150, 12);
    expect(shape.d).toMatch(/^M[\d.]+ [\d.]+(L[\d.]+ [\d.]+){3}Z$/);
  });

  it('drops malformed vertices and zones instead of throwing', () => {
    const good = rect('good', -97, LAT, 0.0002, 0.0002);
    const dirty: LawnArtZone = {
      id: 'dirty',
      vertices: [
        [-97, LAT],
        [NaN, LAT] as Position,
        ['x', 'y'] as unknown as Position,
        [-97 + 0.0002, LAT],
        [-97 + 0.0002, LAT + 0.0002],
      ],
    };
    const broken = { id: 'broken', vertices: null as unknown as Position[] };
    const shapes = layoutLawnArt([good, dirty, broken], 320, 150, 12);
    expect(shapes.map((s) => s.id)).toEqual(['good', 'dirty']);
    expect(shapes[1].points).toHaveLength(3);
    for (const p of shapes.flatMap((s) => s.points)) {
      expect(Number.isFinite(p.x) && Number.isFinite(p.y)).toBe(true);
    }
  });
});

describe('hasDrawableZone', () => {
  it('is true only when some zone has three good vertices', () => {
    expect(hasDrawableZone([])).toBe(false);
    expect(hasDrawableZone([{ id: 'a', vertices: [[0, 0], [1, 1]] }])).toBe(false);
    // Three vertices on one point: nothing would be drawn.
    expect(hasDrawableZone([{ id: 'a', vertices: [[1, 1], [1, 1], [1, 1]] }])).toBe(false);
    expect(hasDrawableZone([rect('a', -97, LAT, 0.0002, 0.0002)])).toBe(true);
  });
});

describe('stripeLines', () => {
  it('lays 45 degree bands that cover the whole box', () => {
    const lines = stripeLines(320, 150, 9);
    expect(lines.length).toBeGreaterThan(10);
    for (const line of lines) {
      // Up and to the right at 45 degrees.
      expect(line.x2 - line.x1).toBeCloseTo(line.y1 - line.y2, 0);
    }
    // The first band starts left of the box and the last reaches past its right edge.
    expect(lines[0].x1).toBeLessThan(0);
    expect(lines[lines.length - 1].x2).toBeGreaterThan(320);
    // Bands and gaps are equal: the x step is two bands times sqrt(2).
    expect(lines[1].x1 - lines[0].x1).toBeCloseTo(18 * Math.SQRT2, 0);
  });

  it('returns nothing for an empty box or band', () => {
    expect(stripeLines(0, 150, 9)).toEqual([]);
    expect(stripeLines(320, 150, 0)).toEqual([]);
  });
});

describe('shapeCenter', () => {
  it('is the middle of the bounding box', () => {
    expect(
      shapeCenter({ id: 'a', d: '', points: [{ x: 10, y: 20 }, { x: 30, y: 20 }, { x: 30, y: 60 }] }),
    ).toEqual({ x: 20, y: 40 });
  });
});

describe('fitBoxToView', () => {
  it('a view wider than the box keeps scale 1 and centers the box sideways', () => {
    expect(fitBoxToView(320, 150, 353)).toEqual({ scale: 1, offsetX: 16.5, offsetY: 0 });
  });

  it('a view exactly as wide as the box needs no offset', () => {
    expect(fitBoxToView(320, 150, 320)).toEqual({ scale: 1, offsetX: 0, offsetY: 0 });
  });

  it('a narrower view shrinks the box and centers it vertically', () => {
    expect(fitBoxToView(320, 150, 160)).toEqual({ scale: 0.5, offsetX: 0, offsetY: 37.5 });
  });

  it('degenerate sizes fall back to the identity, never NaN', () => {
    expect(fitBoxToView(320, 150, 0)).toEqual({ scale: 1, offsetX: 0, offsetY: 0 });
    expect(fitBoxToView(0, 150, 300)).toEqual({ scale: 1, offsetX: 0, offsetY: 0 });
    expect(fitBoxToView(320, 150, Number.NaN)).toEqual({ scale: 1, offsetX: 0, offsetY: 0 });
  });
});
