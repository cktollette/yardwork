import { CURVE_DOT_RADIUS, curveGeometry } from './growthCurve';

const curve = (values: number[], todayIndex: number, usual: number) => ({
  values,
  todayIndex,
  usual,
  startLabel: 'Last mow',
  endLabel: 'Fri',
});
const PAD = CURVE_DOT_RADIUS + 1.5;

describe('curveGeometry', () => {
  it('runs left to right, 0 on the baseline, and meets the usual on the due day', () => {
    const g = curveGeometry(curve([0, 1, 2, 3, 4], 2, 4), 200, 112);
    expect(g.solid.startsWith(`M${PAD} ${112 - PAD}`)).toBe(true);
    expect(g.today.x).toBeCloseTo(100);
    expect(g.forecast).not.toBeNull();
    expect(g.forecast!.startsWith('M100 ')).toBe(true);
    expect(g.meet!.x).toBeCloseTo(200 - PAD);
    expect(g.meet!.y).toBeCloseTo(g.usualY);
    expect(g.area.endsWith('Z')).toBe(true);
  });

  it('interpolates where the count crosses the usual (Due now)', () => {
    const g = curveGeometry(curve([0, 2, 4, 6], 3, 3), 300, 112);
    // 3 is halfway from day 1 to day 2.
    const x = (i: number) => PAD + (i / 3) * (300 - 2 * PAD);
    expect(g.meet!.x).toBeCloseTo(x(1.5));
    expect(g.forecast).toBeNull();
    // Today sits at the right end and below the top.
    expect(g.today.x).toBeCloseTo(300 - PAD);
    expect(g.today.y).toBeGreaterThan(PAD - 0.01);
  });

  it('a count still short of the usual has no meeting dot, and the usual line stays inside', () => {
    const g = curveGeometry(curve([0, 0.5, 1], 2, 4), 200, 112);
    expect(g.meet).toBeNull();
    expect(g.usualY).toBeGreaterThan(PAD - 0.01);
    expect(g.usualY).toBeLessThan(112 - PAD);
  });

  it('a single day (mowed today) draws a point, not NaN', () => {
    const g = curveGeometry(curve([0], 0, 4), 200, 112);
    expect(g.solid).not.toContain('NaN');
    expect(g.area).not.toContain('NaN');
  });
});
