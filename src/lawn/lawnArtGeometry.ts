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

type Point = { x: number; y: number };

function insideRing(p: Point, ring: Point[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i];
    const b = ring[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) {
      inside = !inside;
    }
  }
  return inside;
}

function distanceToSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const t = len2 > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2)) : 0;
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

function distanceToRing(p: Point, ring: Point[]): number {
  let best = Infinity;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    best = Math.min(best, distanceToSegment(p, ring[j], ring[i]));
  }
  return best;
}

const ANCHOR_GRID = 24;
/** Distances this close count as equal when picking an anchor. */
const TIE = 0.5;

/**
 * Where a zone's name tag is centered: the point inside the zone farthest
 * from its edges (the pole of inaccessibility), found by a 24 x 24 grid search
 * over the bounding box. On a rectangle that is the middle; on an L, a U, or a
 * zone wrapped around a house it lands on grass in the widest part, not on
 * the house. A ring too thin for any sample to fall inside falls back to the
 * middle of its bounding box.
 */
export function tagAnchor(shape: LawnArtShape): Point {
  const ring = shape.points;
  const xs = ring.map((p) => p.x);
  const ys = ring.map((p) => p.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const middle: Point = { x: (minX + maxX) / 2, y: (minY + maxY) / 2 };
  let best = middle;
  let bestDistance = -1;
  const fromMiddle = (p: Point) => Math.hypot(p.x - middle.x, p.y - middle.y);
  for (let i = 0; i <= ANCHOR_GRID; i++) {
    for (let j = 0; j <= ANCHOR_GRID; j++) {
      // 24 steps each way, so the box middle (step 12) is itself a sample.
      const p = {
        x: minX + (i / ANCHOR_GRID) * (maxX - minX),
        y: minY + (j / ANCHOR_GRID) * (maxY - minY),
      };
      if (!insideRing(p, ring)) continue;
      const d = distanceToRing(p, ring);
      // A tie (a rectangle's long middle line) goes to the sample nearest the
      // bounding box middle, so a rectangle's tag sits in its middle. Ties are
      // within TIE, so the anchor can be up to 0.5 closer to an edge than the
      // single farthest sample; invisible at tag scale.
      if (d > bestDistance + TIE || (d > bestDistance - TIE && fromMiddle(p) < fromMiddle(best))) {
        bestDistance = Math.max(bestDistance, d);
        best = p;
      }
    }
  }
  return best;
}

/** A shape's area in box units (shoelace), for placing tags largest first. */
export function shapeArea(shape: LawnArtShape): number {
  const ring = shape.points;
  let twice = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    twice += ring[j].x * ring[i].y - ring[i].x * ring[j].y;
  }
  return Math.abs(twice) / 2;
}

export interface TagRequest {
  id: string;
  /** The anchor in view coordinates. */
  at: Point;
  /** Zone area, any unit; larger zones are placed first. */
  area: number;
  width: number;
  height: number;
}

export interface PlacedTag {
  id: string;
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * Place name tags over a `viewWidth` x `viewHeight` panel: each tag box is
 * centered on its anchor, then shifted so it sits at least `margin` inside the
 * panel on every side, then placed largest zone first. A tag that would
 * overlap one already placed is not drawn (the name is on the zone's card
 * below). A tag wider than the panel is pinned to the left margin.
 */
export function placeTags(
  requests: TagRequest[],
  viewWidth: number,
  viewHeight: number,
  margin: number,
): PlacedTag[] {
  const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(v, hi));
  const placed: PlacedTag[] = [];
  const ordered = [...requests].sort((a, b) => b.area - a.area);
  for (const r of ordered) {
    const left = clamp(r.at.x - r.width / 2, margin, viewWidth - margin - r.width);
    const top = clamp(r.at.y - r.height / 2, margin, viewHeight - margin - r.height);
    const box = {
      id: r.id,
      left,
      top,
      width: r.width,
      height: r.height,
    };
    const overlaps = placed.some(
      (o) =>
        box.left < o.left + o.width &&
        o.left < box.left + box.width &&
        box.top < o.top + o.height &&
        o.top < box.top + box.height,
    );
    if (!overlaps) placed.push(box);
  }
  // Drawn in the caller's order, whatever order they were placed in.
  return requests.flatMap((r) => placed.filter((p) => p.id === r.id));
}

/**
 * True when at least one zone would actually be drawn: three or more good
 * vertices that do not all sit on one point.
 */
export function hasDrawableZone(zones: LawnArtZone[]): boolean {
  return layoutLawnArt(zones, 100, 100, 0).length > 0;
}

export interface PatternPass {
  /** The direction this pass's lines run, degrees clockwise from north (0 to 179). */
  angle: number;
  lines: StripeLine[];
}

const PASS_KINDS = ['stripes', 'checkerboard', 'diamonds'];

/** The angles a pattern mows (pattern-planner.md section 1), each 0 to 179. */
function passAngles(kind: string, heading: number): number[] {
  const norm = (a: number) => ((a % 180) + 180) % 180;
  if (kind === 'checkerboard') return [norm(heading), norm(heading + 90)];
  if (kind === 'diamonds') return [norm(heading + 30), norm(heading - 30)];
  return [norm(heading)];
}

/**
 * The band lines for a mowing pattern across a `width` x `height` box: one pass for stripes,
 * two for a checkerboard (heading and heading + 90) or diamonds (heading + 30 and heading -
 * 30, which cross at 60 degrees for the long rhombus). Each pass is center lines to stroke at
 * `band` thick, bands and gaps equal, centered on the box and reaching past every corner so a
 * clipped zone is covered whatever the angle. A bad size, band or pattern gives [].
 */
export function patternPasses(
  pattern: { kind: string; heading: number },
  width: number,
  height: number,
  band: number,
): PatternPass[] {
  if (!(band > 0) || !(width > 0) || !(height > 0)) return [];
  if (!PASS_KINDS.includes(pattern?.kind) || !Number.isFinite(pattern?.heading)) return [];
  const cx = width / 2;
  const cy = height / 2;
  // Half the diagonal plus a band: every corner is inside this radius of the middle.
  const reach = Math.hypot(width, height) / 2 + band;
  const period = 2 * band;
  const count = Math.ceil(reach / period);
  return passAngles(pattern.kind, pattern.heading).map((angle) => {
    const rad = (angle * Math.PI) / 180;
    // Along the line (north is up, y down) and across it.
    const along = { x: Math.sin(rad), y: -Math.cos(rad) };
    const across = { x: Math.cos(rad), y: Math.sin(rad) };
    const lines: StripeLine[] = [];
    for (let k = -count; k <= count; k++) {
      const mx = cx + k * period * across.x;
      const my = cy + k * period * across.y;
      lines.push({
        x1: round(mx - reach * along.x),
        y1: round(my - reach * along.y),
        x2: round(mx + reach * along.x),
        y2: round(my + reach * along.y),
      });
    }
    return { angle, lines };
  });
}
