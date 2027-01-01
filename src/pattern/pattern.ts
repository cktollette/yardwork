/**
 * The Pattern planner's model (docs/design/pattern-planner.md, D-139). Pure: no UI, no I/O.
 *
 * A pattern is a kind and a heading. The heading is the direction the stripe lines run, in
 * degrees clockwise from north on the north-up LawnArt. It runs 0 to 179: a stripe at 180 is
 * the same stripe as at 0, and the direction a pass is walked does not change how it looks.
 */

export type PatternKind = 'stripes' | 'checkerboard' | 'diamonds';
export type PatternHeading = 0 | 45 | 90 | 135;
export interface MowPattern {
  kind: PatternKind;
  heading: PatternHeading;
}

export const PATTERN_KINDS: readonly { value: PatternKind; label: string }[] = [
  { value: 'stripes', label: 'Stripes' },
  { value: 'checkerboard', label: 'Checkerboard' },
  { value: 'diamonds', label: 'Diamonds' },
];

export const PATTERN_HEADINGS: readonly PatternHeading[] = [0, 45, 90, 135];

const HEADING_NAMES: Record<PatternHeading, string> = {
  0: 'N-S',
  45: 'NE-SW',
  90: 'E-W',
  135: 'NW-SE',
};

export const headingName = (heading: PatternHeading): string => HEADING_NAMES[heading];

export const kindLabel = (kind: PatternKind): string =>
  PATTERN_KINDS.find((k) => k.value === kind)?.label ?? 'Stripes';

/** `Stripes - E-W`: the plan line on the Lawn card. */
export const patternLabel = (p: MowPattern): string =>
  `${kindLabel(p.kind)} - ${headingName(p.heading)}`;

/** True for a well-formed stored pattern; anything else is dropped by the reader. */
export function isMowPattern(value: unknown): value is MowPattern {
  if (typeof value !== 'object' || value === null) return false;
  const { kind, heading } = value as { kind?: unknown; heading?: unknown };
  return (
    PATTERN_KINDS.some((k) => k.value === kind) &&
    PATTERN_HEADINGS.includes(heading as PatternHeading)
  );
}

/** Square, then diagonal, then the other square, then the other diagonal. */
const CYCLE: readonly PatternHeading[] = [0, 90, 45, 135];

/**
 * The next heading in the rotation (spec section 5): 0, 90, 45, 135, then 0 again, so no two
 * mows in a row share a line and four mows cut the lawn all four ways. A checkerboard at 0 or
 * 90 draws the same lines (so does 45 or 135), so for a checkerboard it steps between 0 and 45.
 * With no earlier pattern the suggestion is 0.
 */
export function suggestHeading(
  lastHeading: PatternHeading | null,
  kind: PatternKind = 'stripes',
): PatternHeading {
  if (lastHeading === null || !PATTERN_HEADINGS.includes(lastHeading)) return 0;
  if (kind === 'checkerboard') return lastHeading % 90 === 0 ? 45 : 0;
  return CYCLE[(CYCLE.indexOf(lastHeading) + 1) % CYCLE.length];
}

/** The plan when none is saved: stripes at the suggested heading. */
export const defaultPlan = (lastHeading: PatternHeading | null): MowPattern => ({
  kind: 'stripes',
  heading: suggestHeading(lastHeading),
});

/** Same lines on the lawn: a checkerboard at 0 is the checkerboard at 90. */
function sameLines(kind: PatternKind, a: PatternHeading, b: PatternHeading): boolean {
  return kind === 'checkerboard' ? a % 90 === b % 90 : a === b;
}

/** True when the plan is the rotation's suggestion for its kind. */
export function followsRotation(plan: MowPattern, lastHeading: PatternHeading | null): boolean {
  return sameLines(plan.kind, plan.heading, suggestHeading(lastHeading, plan.kind));
}

/**
 * The Lawn card's second line (spec section 3): `Your pick.` when the plan leaves the
 * rotation, `Plan it before you cut.` with no earlier pattern, else
 * `Last mow went N-S. Switch it up.`
 */
export function planSubtitle(plan: MowPattern, lastHeading: PatternHeading | null): string {
  if (!followsRotation(plan, lastHeading)) return 'Your pick.';
  if (lastHeading === null) return 'Plan it before you cut.';
  return `Last mow went ${headingName(lastHeading)}. Switch it up.`;
}
