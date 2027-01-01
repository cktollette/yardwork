import {
  defaultPlan,
  followsRotation,
  headingName,
  isMowPattern,
  patternLabel,
  planSubtitle,
  suggestHeading,
} from './pattern';

describe('suggestHeading', () => {
  it('cycles 0, 90, 45, 135, then 0', () => {
    expect(suggestHeading(0)).toBe(90);
    expect(suggestHeading(90)).toBe(45);
    expect(suggestHeading(45)).toBe(135);
    expect(suggestHeading(135)).toBe(0);
    expect(suggestHeading(90, 'diamonds')).toBe(45);
  });

  it('suggests 0 with no earlier pattern', () => {
    expect(suggestHeading(null)).toBe(0);
    expect(suggestHeading(null, 'checkerboard')).toBe(0);
    expect(suggestHeading(7 as never)).toBe(0);
  });

  it('steps a checkerboard between 0 and 45', () => {
    expect(suggestHeading(0, 'checkerboard')).toBe(45);
    expect(suggestHeading(90, 'checkerboard')).toBe(45);
    expect(suggestHeading(45, 'checkerboard')).toBe(0);
    expect(suggestHeading(135, 'checkerboard')).toBe(0);
  });
});

describe('labels', () => {
  it('names every heading by compass and the plan line', () => {
    expect([0, 45, 90, 135].map((h) => headingName(h as never))).toEqual([
      'N-S',
      'NE-SW',
      'E-W',
      'NW-SE',
    ]);
    expect(patternLabel({ kind: 'stripes', heading: 90 })).toBe('Stripes - E-W');
    expect(patternLabel({ kind: 'checkerboard', heading: 45 })).toBe('Checkerboard - NE-SW');
  });

  it('defaults to stripes at the suggestion', () => {
    expect(defaultPlan(null)).toEqual({ kind: 'stripes', heading: 0 });
    expect(defaultPlan(0)).toEqual({ kind: 'stripes', heading: 90 });
  });
});

describe('planSubtitle', () => {
  it('has the three cases', () => {
    expect(planSubtitle({ kind: 'stripes', heading: 0 }, null)).toBe('Plan it before you cut.');
    expect(planSubtitle({ kind: 'stripes', heading: 90 }, 0)).toBe(
      'Last mow went N-S. Switch it up.',
    );
    expect(planSubtitle({ kind: 'stripes', heading: 45 }, 0)).toBe('Your pick.');
    expect(planSubtitle({ kind: 'stripes', heading: 90 }, null)).toBe('Your pick.');
  });

  it('counts a checkerboard at the same lines as following the rotation', () => {
    expect(followsRotation({ kind: 'checkerboard', heading: 135 }, 0)).toBe(true);
    expect(followsRotation({ kind: 'checkerboard', heading: 90 }, 0)).toBe(false);
  });
});

describe('isMowPattern', () => {
  it('takes only a known kind and one of the four headings', () => {
    expect(isMowPattern({ kind: 'diamonds', heading: 135 })).toBe(true);
    for (const bad of [
      null,
      'stripes',
      { kind: 'plaid', heading: 0 },
      { kind: 'stripes', heading: 30 },
      { kind: 'stripes', heading: '0' },
      { kind: 'stripes' },
    ]) {
      expect(isMowPattern(bad)).toBe(false);
    }
  });
});
