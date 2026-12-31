import type { Position } from '../mow/models';
import { MIN_BOUNDARY_VERTICES } from '../mow/repositories';

/**
 * Mid-edge handles for a closed ring (backlog "Mid-edge vertex insertion").
 *
 * A closed ring of n points has n edges: i to i + 1, and the closing edge from the last
 * point back to the first. Each edge gets one handle at its middle; dragging or tapping it
 * adds a point there. Plain lon/lat averages: at lawn scale the error is far under a pixel.
 */
export function edgeMidpoints(vertices: Position[]): Position[] {
  const n = vertices.length;
  if (n < MIN_BOUNDARY_VERTICES) return [];
  return vertices.map((a, i) => {
    const b = vertices[(i + 1) % n];
    return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  });
}

/**
 * Adds the middle of edge `edge` as a new point, right after the edge's first point. The
 * closing edge (the last index) appends, which is the same place on a closed ring. Returns
 * the ring unchanged for an edge that does not exist.
 */
export function insertMidpoint(vertices: Position[], edge: number): Position[] {
  const mids = edgeMidpoints(vertices);
  if (!Number.isInteger(edge) || edge < 0 || edge >= mids.length) return vertices;
  return [...vertices.slice(0, edge + 1), mids[edge], ...vertices.slice(edge + 1)];
}
