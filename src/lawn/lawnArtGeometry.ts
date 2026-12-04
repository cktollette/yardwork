import type { Position } from '../mow/models';

/**
 * Pure geometry for LawnArt: the user's zones, fitted into a box with one
 * uniform scale (never distorted), plus the 45 degree mowing stripes that are
 * clipped to each zone. No UI, no I/O.
 */

export interface LawnArtZone {
  id: string;
  /** The zone's name, for its tag when the art shows names. Optional. */
  name?: string;
  /** Open ring of `[longitude, latitude]` vertices, as stored on the zone. */
  vertices: Position[];
}

export interface LawnArtShape {
  id: string;
  /** Closed SVG path in box coordinates, e.g. "M10 20L30 40L5 60Z". */
  d: string;
  /** The same ring as points, for placing a tag at the zone's middle. */
  points: { x: number; y: number }[];
}

export interface StripeLine {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

function isFinitePosition(p: unknown): p is Position {
  return (
    Array.isArray(p) &&
    p.length >= 2 &&
    typeof p[0] === 'number' &&
    typeof p[1] === 'number' &&
    Number.isFinite(p[0]) &&
    Number.isFinite(p[1])
  );
}

/** A zone's usable vertices: malformed points are dropped, never thrown on. */
function usableVertices(zone: LawnArtZone): Position[] {
  return Array.isArray(zone.vertices) ? zone.vertices.filter(isFinitePosition) : [];
}

const round = (n: number) => Math.round(n * 10) / 10;

/**
 * Fit the zones into a `width` x `height` box with `padding` on every side.
 * Longitude is scaled by the cosine of the lawn's latitude so shapes keep
 * their real proportions, north is up, and every zone shares one scale, so
 * zones keep their real size and position relative to each other. Zones with
 * fewer than three good vertices are left out. Returns [] when nothing can be
 * drawn.
 */
export function layoutLawnArt(
  zones: LawnArtZone[],
  width: number,
  height: number,
  padding: number,
): LawnArtShape[] {
  const drawable = zones
    .map((zone) => ({ id: zone.id, vertices: usableVertices(zone) }))
    .filter((zone) => zone.vertices.length >= 3);
  if (drawable.length === 0) return [];

  const all = drawable.flatMap((zone) => zone.vertices);
  const meanLat = all.reduce((sum, p) => sum + p[1], 0) / all.length;
  const lonScale = Math.cos((meanLat * Math.PI) / 180);
  // Planar, y down (north up on screen).
  const project = (p: Position) => ({ x: p[0] * lonScale, y: -p[1] });

  const projected = drawable.map((zone) => ({ id: zone.id, points: zone.vertices.map(project) }));
  const flat = projected.flatMap((zone) => zone.points);
  const minX = Math.min(...flat.map((p) => p.x));
  const maxX = Math.max(...flat.map((p) => p.x));
  const minY = Math.min(...flat.map((p) => p.y));
  const maxY = Math.max(...flat.map((p) => p.y));
  const spanX = maxX - minX;
  const spanY = maxY - minY;
  const innerW = Math.max(0, width - 2 * padding);
  const innerH = Math.max(0, height - 2 * padding);
  // A zero span on one axis (all points in a line) still gets a finite scale
  // from the other; zero on both means there is nothing to draw.
  const scale = Math.min(
    spanX > 0 ? innerW / spanX : Infinity,
    spanY > 0 ? innerH / spanY : Infinity,
  );
  if (!Number.isFinite(scale) || scale <= 0) return [];

  const offsetX = (width - spanX * scale) / 2;
  const offsetY = (height - spanY * scale) / 2;

  return projected.map((zone) => {
    const points = zone.points.map((p) => ({
      x: round((p.x - minX) * scale + offsetX),
      y: round((p.y - minY) * scale + offsetY),
    }));
    const d = `${points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x} ${p.y}`).join('')}Z`;
    return { id: zone.id, d, points };
  });
}

/**
 * The 45 degree stripe bands across a `width` x `height` box, as center lines
 * to stroke at `band` thick. Bands and gaps are the same thickness. Each line
 * runs from the bottom edge up and to the right, overshooting the box so a
 * clipped zone is covered to its corners.
 */
export function stripeLines(width: number, height: number, band: number): StripeLine[] {
  if (!(band > 0) || !(width > 0) || !(height > 0)) return [];
  // Perpendicular period is two bands; along the x axis that is 2 * band * sqrt(2).
  const step = 2 * band * Math.SQRT2;
  const lines: StripeLine[] = [];
  for (let x = -height - band; x < width + band; x += step) {
    lines.push({ x1: round(x), y1: height + band, x2: round(x + height + 2 * band), y2: -band });
  }
  return lines;
}

/**
 * How a `boxWidth` x `boxHeight` box lands inside a view `viewWidth` wide and
 * `boxHeight` tall when it is scaled uniformly to fit and centered (an SVG
 * viewBox with the default "meet"). Returns the scale and the offsets, so a
 * point in box coordinates can be placed in view coordinates:
 * `x * scale + offsetX`, `y * scale + offsetY`. A wide view letterboxes the
 * box left and right at scale 1; a narrow one shrinks it and centers it
 * vertically.
 */
export function fitBoxToView(
  boxWidth: number,
  boxHeight: number,
  viewWidth: number,
): { scale: number; offsetX: number; offsetY: number } {
  if (!(boxWidth > 0) || !(boxHeight > 0) || !(viewWidth > 0)) {
    return { scale: 1, offsetX: 0, offsetY: 0 };
  }
  const scale = Math.min(viewWidth / boxWidth, 1);
  return {
    scale,
    offsetX: (viewWidth - boxWidth * scale) / 2,
    offsetY: (boxHeight - boxHeight * scale) / 2,
  };
}

/** The middle of a shape's bounding box, for a name tag. */
export function shapeCenter(shape: LawnArtShape): { x: number; y: number } {
  const xs = shape.points.map((p) => p.x);
  const ys = shape.points.map((p) => p.y);
  return {
    x: (Math.min(...xs) + Math.max(...xs)) / 2,
    y: (Math.min(...ys) + Math.max(...ys)) / 2,
  };
}

/**
 * True when at least one zone would actually be drawn: three or more good
 * vertices that do not all sit on one point.
 */
export function hasDrawableZone(zones: LawnArtZone[]): boolean {
  return layoutLawnArt(zones, 100, 100, 0).length > 0;
}
