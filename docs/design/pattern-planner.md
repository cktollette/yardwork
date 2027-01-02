# Pattern planner spec

Status: ready to build (design track, 2026-12-31). This is for App track item 20, the fourth and
last piece of v1.5 "Show off your lawn" (D-122). Backlog row: "Pattern planner
(stripe/checker/diamond)" (Guide, v1.5, L), with the note "Prototype in isolation first".

The redesign spec (`docs/design/redesign.md`) applies: its tokens, components and rules. There
are no new color tokens. Three type tokens, one job each (added in PR 1): `patternPlan` 17
semibold (the Lawn card's plan line), `patternSuggested` 11 medium (the `Suggested` label) and
`compassTag` 11 semibold (the `N` tag). There is no Figma frame: one card on Lawn and one pushed screen, built
from Card, LawnArt, SegmentedControl, Chip, Button and Eyebrow.

Decision: D-139.

What it is: before you mow, pick a pattern (stripes, checkerboard or diamonds) and a direction.
Klippa draws it on your own traced lawn, so you can see it before you cut it. It also tells you
which direction to go this time so you are not running the same tracks every week.

The pattern you mowed is saved on the mow. Mow detail and the share card then draw your real
pattern instead of the default 45 degree stripes. The pillar is Guide: do it better, because
changing direction each mow keeps the turf from leaning one way and the wheels from rutting.
The share card with your own checkerboard on your own lawn is the screenshot the backlog row is
after.

What it is not:
- no turn-by-turn guidance or GPS track while mowing
- no custom or freehand patterns (three kinds, four directions)
- no mower-width math or pass counts
- no per-zone patterns: one pattern for the whole mow, drawn across every zone

## 1. The model

`MowPattern = { kind: 'stripes' | 'checkerboard' | 'diamonds'; heading: 0 | 45 | 90 | 135 }`.

**Heading** is the direction the stripe lines run, in degrees clockwise from north, on the
north-up LawnArt (`layoutLawnArt` already draws north up). Each heading has a compass name:

| heading | name |
|---|---|
| 0 | `N-S` |
| 45 | `NE-SW` |
| 90 | `E-W` |
| 135 | `NW-SE` |

**What each kind draws:**
- **Stripes:** one pass of bands along `heading`.
- **Checkerboard:** two passes, along `heading` and along `heading + 90`. At heading 45 that is
  the diagonal checkerboard.
- **Diamonds:** two passes, along `heading + 30` and `heading - 30`. Those cross at 60 degrees,
  which gives the long rhombus diamond lawns are known for, not squares.

`heading` runs 0 to 179, because a stripe at 180 is the same stripe as at 0. The direction you
walk a pass does not change how it looks, so it is not modeled.

## 2. Drawing (the geometry, shared by every surface)

`stripeLines` today draws 45 degree bands only. It becomes `patternPasses(pattern, width,
height, band)`, a pure function in `lawnArtGeometry.ts`. It returns one or two lists of band
lines, each at its angle, covering the box with a margin so no corner is left bare after
rotation.

**LawnArt takes an optional `pattern` prop:**
- **No prop:** today's art exactly, with the `stripeLight` base and `greenLight` bands at 45.
  Every existing screen stays pixel-identical until it passes a pattern.
- **Stripes:** the `stripeLight` base and `greenLight` bands along the heading.
- **Checkerboard and diamonds:** the `stripeLight` base, then each pass as `greenLight` bands in
  a group at 50 percent opacity. Where bands from both passes cross, the cell is darker; where
  neither does, it is light. That gives four tones, which is what a real two-pass lawn looks
  like (light-light, dark-dark and two mixed).
- Band width stays 9 in the 320 box. The clip to each zone and the 2 px `primary` outline are
  unchanged.

**Accessibility:** LawnArt's label gains the pattern, as in `Lawn drawing, checkerboard, N-S`.

## 3. The Lawn tab: Pattern card

This is a new card on `LawnHomeScreen`, under the Lawn Album card (D-135) and above the zone
cards. It shows only when the lawn has at least one drawable zone (`hasDrawableZone`). Without a
lawn there is nothing to draw on.

The whole card is one pressable with role `button` and label `Pattern planner, next: stripes
E-W`:
- **Top line:** the eyebrow `NEXT MOW` at the left, and a 16 chevron in `textSecondary` at the
  right.
- **Art (12 below):** the lawn in LawnArt, 120 tall, on a `background` panel (radius 8),
  drawn with the planned pattern.
- **Text (12 below):** the plan in 17 semibold `ink`, as `Stripes - E-W`. Under it, in 15
  `textSecondary`, one line:
  - if the plan follows the rotation (section 5): `Last mow went N-S. Switch it up.`
  - with no earlier pattern: `Plan it before you cut.`
  - if the user picked a heading outside the rotation: `Your pick.`
- **Tap:** pushes `PatternPlanner`.

## 4. The Pattern planner screen (route `PatternPlanner`)

Header/Title `Pattern`. Ground `background`, padding 16. Top to bottom:

1. **Preview card.**
   - The lawn in LawnArt, as tall as the card allows in a square: full card width, height equal
     to the width, capped at 360. It has zone name tags off. The art sits on a `background`
     panel (radius 8) inside the card, like the Lawn card's art, so the white tag below has
     ground under it (white on the white card would vanish).
   - Over the art's top right corner, 8 in: a compass tag, a white pill, `compassTag` (11
     semibold) `ink`, reading `N` with a small up arrow. VoiceOver reads `North is up`. It tells
     the user north is up, because people think of their lawn from the street, not from the map.
2. **Plan card**, 12 below the preview card (changed 2027-01-01: PR 1 put these on the ground,
   where the SegmentedControl's `background` trough disappears into the `background` ground and
   only the white selected segment shows). One white card holds items 2a to 2c:
   a. **Kind:** a SegmentedControl, full width: `Stripes` | `Checkerboard` | `Diamonds`. On the
      white card its trough shows, as on every other screen.
   b. **Direction:** 16 below, the eyebrow `DIRECTION`. Then 8 below, four Chips in one row:
      `N-S`, `NE-SW`, `E-W`, `NW-SE`. Selected is filled (filled means chosen).
      - The suggested heading's chip carries a small `Suggested` label in `patternSuggested`
        (11 medium) `primary` under it. The label follows the rotation (section 5), whatever is
        selected.
   c. **Why line:** 12 below, in 15 `textSecondary`:
      `Switching direction each mow keeps the grass standing straight and the wheels out of
      last week's tracks.` It always shows: it is the Guide half of the feature.
3. **Save:** on the ground, a Primary `Use for my next mow`, 24 below the Plan card, full width.
   - It saves the plan (section 6) and pops back to Lawn. Changes preview live as chips and
     segments change, but nothing saves until this is tapped.
   - **Failure:** Alert `Could not save your pattern` / `Please try again.` The screen stays.

**States:**
- **Loading:** the Lawn screen's data is already loaded. The screen receives the zones through
  the same property load (`useAsyncResource`) and shows ErrorState on a failed read.
- **No drawable zone** (the lawn was deleted elsewhere): centered `Draw your lawn to plan a
  pattern.` and a Primary `Draw your lawn`, which opens Lawn drawing.

**First open:** the plan defaults to stripes at the suggested heading, or stripes N-S with no
history.

## 5. The rotation (the Guide rule)

A pure function: `suggestHeading(lastHeading)` returns the next heading in the cycle 0, 90, 45,
135, then back to 0.
- The cycle alternates square and diagonal, so no two mows in a row share a line, and every
  four mows the lawn has been cut all four ways.
- `lastHeading` is the pattern heading of the newest mow (job `mow` only; leaf cleanups and
  pre-emergents never carry a pattern) that has one.
- With no earlier pattern, the suggestion is 0.

**Kinds and the rotation:**
- **Checkerboard** at 0 or 90 draws the same lines, and so does 45 or 135. For the suggestion,
  checkerboard steps between 0 and 45.
- **Diamonds** steps the same way as stripes.
- Chips the user can pick always show all four headings. For checkerboard, 0 and 90 (and 45 and
  135) preview the same, and that is honest, so they are not hidden.

## 6. Storage

**The plan:** one persisted key, `pattern_plan`, with a version envelope: `{ version: 1, plan:
MowPattern }`. It is device-level, one plan at a time. A malformed read drops to no plan and is
dev-logged.

**On the mow:** `Mow.pattern?: MowPattern`. This is an additive schema bump (absent means no
pattern, so no data transform) and is chain-tested from the oldest version. Malformed reads drop
the field. It is set on save (below) and only ever on job `mow`.

## 7. Save mow, Mow detail, the share card

**Save mow:** when the job is `mow` and the lawn has a drawable zone, there is a `Pattern` row
in the form, under `Zones`.
- It holds the same three-segment control and four direction chips as the planner, compact,
  with no preview.
- **Prefill:** the saved plan if there is one, otherwise nothing selected. The row says `Skip`
  when nothing is selected, and a mow can be saved with no pattern.
- **On save:** the pattern is written to the mow. If it matched the plan, the plan advances to
  the next suggestion (same kind, `suggestHeading`), so the Lawn card is always about the next
  mow.
- **Mow edit:** the same row, editing the mow's pattern. It never touches the plan.

**Mow detail:** in the no-photo hero, LawnArt draws the mow's pattern when it has one. Under the
art, the caption gains the pattern: `Whole lawn - Front, Back - Checkerboard N-S`. The Details
card gains a `Pattern` row, `Checkerboard - N-S`, dropped when absent.

**Share card** (square and Story, `MowShareCard`): the lawn art draws the mow's pattern when it
has one. There is no text change: the art is the point. A mow without a pattern draws as today.

## 8. Free and Pro

Free. Planning and logging a pattern is generation, and the share card it makes is the point of
the "Show off your lawn" wave (marketing reach). There is nothing to interpret.

## 9. Privacy

Nothing leaves the phone. The pattern is two small fields on the mow and one key on the device.
There is no policy change.

## 10. Build split (prototype first)

**PR 1, the prototype (M):**
- `patternPasses` and the LawnArt `pattern` prop
- `suggestHeading`
- the Lawn card and the `PatternPlanner` screen, with the plan key
- no mow field, no Save mow row, no share card change

It rides the next TestFlight build. No native change: it is SVG and React Native only.
- **What the prototype must answer:** do the three patterns read as lawn patterns, not as
  plaid, on real traced lawns (the smoke seed's two-zone lawn, a thin side strip, an L around a
  house)?
- **What to check:** the smoke screenshots of the planner at each kind. Kent's look on his
  phone goes in the digest under risky UI.

**PR 2, the hookup (M):** held until one digest cycle passes with no objection to PR 1's look.
- the `Mow.pattern` field and its migration
- the Save mow and Mow edit row
- the plan advancing on save
- Mow detail and the share card drawing the pattern

**Tests, PR 1:**
- `patternPasses`:
  - stripes gives one pass and the two-pass kinds give two
  - the angles for each kind and heading (diamonds are heading plus and minus 30)
  - lines cover all four corners of the box at every angle
  - a bad size or band gives []
- `suggestHeading`: the 0, 90, 45, 135 cycle; no history gives 0; checkerboard steps 0 and 45.
- LawnArt:
  - no `pattern` prop renders exactly today's lines (snapshot against current)
  - two-pass groups have opacity 0.5
  - the label includes the pattern
- Lawn card:
  - hidden with no drawable zone
  - the three subtitle cases
  - a tap navigates
- Planner:
  - live preview on change
  - nothing saved until `Use for my next mow`
  - the save failure Alert
  - the no-zone state
  - the `Suggested` label on the right chip
- Plan key: round trip, malformed read dropped, version envelope.

**Tests, PR 2:**
- The migration, chain-tested from the oldest version.
- A malformed `pattern` is dropped on read.
- The Save mow row:
  - prefills from the plan, `Skip` with none
  - saving with the plan advances the plan; saving with another pattern does not
  - hidden for leaf cleanup and pre-emergent, and with no lawn
- Mow edit edits the mow only.
- Mow detail caption and row.
- The share card passes the pattern to LawnArt.

**Look at it on a real phone first:**
- the two-pass patterns at small sizes (the Lawn card at 120 tall, the share card), where four
  tones can turn to mud
- that the compass tag reads as north, not as a button
