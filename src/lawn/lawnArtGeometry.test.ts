import {
  hasDrawableZone,
  layoutLawnArt,
  patternPasses,
  fitBoxToView,
  placeTags,
  shapeArea,
  tagAnchor,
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
    expect(
      layoutLawnArt(
        [
          {
            id: 'a',
            vertices: [
              [0, 0],
              [1, 1],
            ],
          },
        ],
        320,
        150,
        12,
      ),
    ).toEqual([]);
    // Three copies of one point: no span on either axis.
    expect(
      layoutLawnArt(
        [
          {
            id: 'a',
            vertices: [
              [1, 1],
              [1, 1],
              [1, 1],
            ],
          },
        ],
        320,
        150,
        12,
      ),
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
    expect(
      hasDrawableZone([
        {
          id: 'a',
          vertices: [
            [0, 0],
            [1, 1],
          ],
        },
      ]),
    ).toBe(false);
    // Three vertices on one point: nothing would be drawn.
    expect(
      hasDrawableZone([
        {
          id: 'a',
          vertices: [
            [1, 1],
            [1, 1],
            [1, 1],
          ],
        },
      ]),
    ).toBe(false);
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

const shape = (points: { x: number; y: number }[]) => ({ id: 'z', d: '', points });

describe('tagAnchor', () => {
  it('is the middle of a rectangle', () => {
    const a = tagAnchor(
      shape([
        { x: 0, y: 0 },
        { x: 240, y: 0 },
        { x: 240, y: 120 },
        { x: 0, y: 120 },
      ]),
    );
    expect(a.x).toBeCloseTo(120, 0);
    expect(a.y).toBeCloseTo(60, 0);
  });

  it('lands on grass in the widest arm of an L, not in the notch', () => {
    // An L: a 200 x 60 bottom arm and a 60 wide arm up the left side.
    // The bounding box middle (100, 100) is in the notch, outside the zone.
    const ring = [
      { x: 0, y: 0 },
      { x: 60, y: 0 },
      { x: 60, y: 140 },
      { x: 200, y: 140 },
      { x: 200, y: 200 },
      { x: 0, y: 200 },
    ];
    const a = tagAnchor(shape(ring));
    const inside = (a.x <= 60 && a.y >= 0) || (a.y >= 140 && a.x <= 200);
    expect(inside).toBe(true);
    // Deep in the corner where the arms meet, about 30 from the nearest edge.
    expect(a.x).toBeLessThan(60);
    expect(a.y).toBeGreaterThan(140);
  });

  it('falls back to the bounding box middle when no sample is inside', () => {
    expect(
      tagAnchor(
        shape([
          { x: 0, y: 0 },
          { x: 100, y: 0 },
          { x: 50, y: 0 },
        ]),
      ),
    ).toEqual({
      x: 50,
      y: 0,
    });
  });
});

describe('shapeArea', () => {
  it('is the shoelace area, whichever way the ring winds', () => {
    const sq = [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 20 },
      { x: 0, y: 20 },
    ];
    expect(shapeArea(shape(sq))).toBe(200);
    expect(shapeArea(shape([...sq].reverse()))).toBe(200);
  });
});

describe('placeTags', () => {
  const tag = (id: string, x: number, y: number, area: number, width = 60) => ({
    id,
    at: { x, y },
    area,
    width,
    height: 20,
  });

  it('centers a tag on its anchor when it fits', () => {
    expect(placeTags([tag('a', 160, 75, 1)], 320, 150, 6)).toEqual([
      { id: 'a', left: 130, top: 65, width: 60, height: 20 },
    ]);
  });

  it('clamps a tag at least 6 inside the panel on every side', () => {
    const [nw] = placeTags([tag('nw', 0, 0, 1)], 320, 150, 6);
    expect([nw.left, nw.top]).toEqual([6, 6]);
    const [se] = placeTags([tag('se', 320, 150, 1)], 320, 150, 6);
    expect([se.left + se.width, se.top + se.height]).toEqual([314, 144]);
  });

  it('pins a tag wider or taller than the panel to the left and top margin', () => {
    const [wide] = placeTags([tag('w', 50, 20, 1, 132)], 100, 30, 6);
    expect([wide.left, wide.top]).toEqual([6, 6]);
  });

  it('places the largest zone first and leaves off a tag that would overlap', () => {
    const placed = placeTags([tag('small', 170, 75, 10), tag('big', 160, 75, 500)], 320, 150, 6);
    expect(placed.map((t) => t.id)).toEqual(['big']);
  });

  it('keeps two tags that only touch side by side', () => {
    const placed = placeTags([tag('a', 100, 75, 2), tag('b', 160, 75, 1)], 320, 150, 6);
    expect(placed.map((t) => t.id)).toEqual(['a', 'b']);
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

describe('patternPasses', () => {
  const W = 320;
  const H = 150;
  const BAND = 9;
  const angleOf = (l: { x1: number; y1: number; x2: number; y2: number }) => {
    // Clockwise from north with y down; folded to 0..179.
    const deg = (Math.atan2(l.x2 - l.x1, -(l.y2 - l.y1)) * 180) / Math.PI;
    return Math.round(((deg % 180) + 180) % 180);
  };

  it('gives one pass for stripes and two for the two-pass kinds', () => {
    expect(patternPasses({ kind: 'stripes', heading: 0 }, W, H, BAND)).toHaveLength(1);
    expect(patternPasses({ kind: 'checkerboard', heading: 0 }, W, H, BAND)).toHaveLength(2);
    expect(patternPasses({ kind: 'diamonds', heading: 0 }, W, H, BAND)).toHaveLength(2);
  });

  it('runs each pass at its angle (diamonds are heading plus and minus 30)', () => {
    const angles = (kind: string, heading: number) =>
      patternPasses({ kind, heading }, W, H, BAND).map((p) => p.angle);
    expect(angles('stripes', 135)).toEqual([135]);
    expect(angles('checkerboard', 45)).toEqual([45, 135]);
    expect(angles('checkerboard', 90)).toEqual([90, 0]);
    expect(angles('diamonds', 0)).toEqual([30, 150]);
    expect(angles('diamonds', 135)).toEqual([165, 105]);
    for (const pass of patternPasses({ kind: 'diamonds', heading: 45 }, W, H, BAND)) {
      for (const line of pass.lines) expect(angleOf(line)).toBe(pass.angle);
    }
  });

  it('covers all four corners at every angle', () => {
    const corners = [
      [0, 0],
      [W, 0],
      [0, H],
      [W, H],
    ];
    for (const heading of [0, 45, 90, 135]) {
      for (const kind of ['stripes', 'checkerboard', 'diamonds']) {
        for (const pass of patternPasses({ kind, heading }, W, H, BAND)) {
          for (const [px, py] of corners) {
            // Within a band of some line, and inside that line's length.
            const covered = pass.lines.some(({ x1, y1, x2, y2 }) => {
              const dx = x2 - x1;
              const dy = y2 - y1;
              const len = Math.hypot(dx, dy);
              const t = ((px - x1) * dx + (py - y1) * dy) / (len * len);
              const dist = Math.abs((px - x1) * dy - (py - y1) * dx) / len;
              return t >= 0 && t <= 1 && dist <= BAND + 0.2;
            });
            expect(covered).toBe(true);
          }
        }
      }
    }
  });

  it('spaces bands two bands apart', () => {
    const [pass] = patternPasses({ kind: 'stripes', heading: 90 }, W, H, BAND);
    const ys = pass.lines.map((l) => l.y1);
    expect(ys[1] - ys[0]).toBeCloseTo(2 * BAND, 0);
  });

  it('gives [] for a bad size, band or pattern', () => {
    const ok = { kind: 'stripes', heading: 0 };
    expect(patternPasses(ok, 0, H, BAND)).toEqual([]);
    expect(patternPasses(ok, W, NaN, BAND)).toEqual([]);
    expect(patternPasses(ok, W, H, 0)).toEqual([]);
    expect(patternPasses({ kind: 'plaid', heading: 0 }, W, H, BAND)).toEqual([]);
    expect(patternPasses({ kind: 'stripes', heading: NaN }, W, H, BAND)).toEqual([]);
    expect(patternPasses(null as never, W, H, BAND)).toEqual([]);
  });
});
