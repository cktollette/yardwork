import type { GrowthCurve } from './growthCardModel';

/** The curve's height on the Grass growth card (bold-home.md). */
export const CURVE_HEIGHT = 112;
export const CURVE_DOT_RADIUS = 4.5;

type Point = { x: number; y: number };

export type CurveGeometry = {
  /** Solid line from the start day to today. */
  solid: string;
  /** The area under the solid line, down to the baseline. */
  area: string;
  /** Dotted line from today to the due day, or null with no forecast. */
  forecast: string | null;
  /** The open dot on today. */
  today: Point;
  /** The filled dot where the count meets the usual, or null if it never does. */
  meet: Point | null;
  /** Height of the dashed usual line. */
  usualY: number;
};

const r = (n: number) => Math.round(n * 10) / 10;
const line = (points: readonly Point[]) =>
  points.map((p, i) => `${i === 0 ? 'M' : 'L'}${r(p.x)} ${r(p.y)}`).join(' ');

/**
 * Where the curve's parts sit in a `width` by `height` box: x by day, y by
 * cumulative growing days from 0 at the bottom to a little above the larger
 * of the usual and the highest value. Pure, so the drawing is testable.
 */
export function curveGeometry(curve: GrowthCurve, width: number, height: number): CurveGeometry {
  const pad = CURVE_DOT_RADIUS + 1.5;
  const { values, todayIndex, usual } = curve;
  const last = Math.max(values.length - 1, 1);
  const top = Math.max(usual, ...values, 0.1) * 1.12;
  const x = (i: number) => pad + (i / last) * (width - 2 * pad);
  const y = (v: number) => height - pad - (v / top) * (height - 2 * pad);
  const points = values.map((v, i) => ({ x: x(i), y: y(v) }));
  const solidPoints = points.slice(0, todayIndex + 1);
  const baseline = height - pad;
  const today = points[todayIndex];

  let meet: Point | null = null;
  for (let i = 0; i < values.length; i++) {
    if (values[i] < usual) continue;
    if (i === 0) meet = { x: x(0), y: y(usual) };
    else {
      // Linear between the day before and the day it got there.
      const t = (usual - values[i - 1]) / (values[i] - values[i - 1]);
      meet = { x: x(i - 1 + t), y: y(usual) };
    }
    break;
  }

  return {
    solid: line(solidPoints),
    area: `${line(solidPoints)} L${r(today.x)} ${r(baseline)} L${r(points[0].x)} ${r(baseline)} Z`,
    forecast: todayIndex < values.length - 1 ? line(points.slice(todayIndex)) : null,
    today,
    meet,
    usualY: y(usual),
  };
}
