# Home screen spec

Status: ON HOLD, do not build (2026-12-02, D-094). Kent ruled the September design is the base;
this spec is being rewritten to match it. See `docs/now.md`. Was: ready to build (2026-12-01). Pillar: Prove. Tier: everything on Home is free.
Implements audit PR 2.2 for Home (`docs/design-audit.md` section 2) and closes the six open
questions from September.

Figma (7 state frames, editable, token variables bound):
https://www.figma.com/design/LGL88AtvXehzHeBCOJeGJd?node-id=1-395

The frames are set in Inter because SF Pro is not available to the Figma connector. The app keeps
the system font. Sizes, weights, spacing, and colors in the frames are exact; glyph widths are not.

Written against `src/home/HomeScreen.tsx` at `016bc1a`.

## The idea

Home answers one question: is my streak alive, and what do I do about it. The streak sits on the
white ground with no card around it, one filled button sits under it, and everything else is a
bordered card below. The button changes job with the week:

- Not mowed this week: the button starts a mow. This is the metric.
- Mowed this week: the button shares the mow. This is the celebration.

One filled element per screen. Nothing else on Home is filled.

## Layout (populated, top to bottom)

`ScrollView`, ground `colors.background`. `contentContainerStyle`: `padding: spacing.lg`,
`gap: spacing.lg`, `paddingBottom: spacing.xxl` so the last card clears the lifted MOW button.
On a 390 x 844 device the whole populated screen fits without scrolling.

### 1. Hero (no card, directly on the ground)

Centered column, `paddingTop: spacing.sm`, `paddingBottom: spacing.sm`.

| Element | Type | Color | Spacing |
|---|---|---|---|
| Streak number | `typography.display` (72), weight 700, tabular-nums | `colors.ink` | |
| Label `WEEK STREAK` | `typography.caption`, uppercase, `letterSpacing: 1` | `colors.textSecondary` | `marginTop: spacing.xs` |
| Status pill | outline pill, see below | see below | `marginTop: spacing.md` |
| Best line | `typography.caption` | `colors.textSecondary` | `marginTop: spacing.sm` |

Status pill: `paddingHorizontal: spacing.md`, `paddingVertical: spacing.xs`, `radii.pill`,
`borderWidth: 1`, fill `colors.surface`, text `typography.caption` weight 600. It is information,
not a control: not pressable, never filled.

- Good news (mowed this week, mowing now): border `colors.primary`, text `colors.primary`.
- Needs action (everything else): border `colors.border`, text `colors.ink`.

Accessibility: the hero is one element with the label "{n} week streak. {status pill text}."

### 2. Primary action

Shared `Button`, `variant="primary"`, `fullWidth`. Label and target depend on state (table below).
Hidden while a mow is in progress, because the in-progress banner already owns that moment.

### 3. Last mow card

`Card`, whole card pressable, navigates to `MowDetail` for the newest mow. Pressed: opacity 0.7.

- Eyebrow `LAST MOW` (existing `cardLabel` style).
- Title row: date via `formatMowDate`, `typography.titleLarge` weight 600 `colors.ink`. Right side:
  a 20 pt chevron-right in `colors.textMuted` so the card reads as tappable. Draw it with
  `react-native-svg` (already a dependency), path `m9 18 6-6-6-6` on a 24 viewBox, stroke 2, round caps.
- Meta line, `typography.body` `colors.textSecondary`, `marginTop: spacing.xs`:
  `{duration} - {area} sq ft`. Drop ` - {area} sq ft` when the mow has no covered area.
- Chips row, `marginTop: spacing.sm`, `gap: spacing.xs`: `HocChip` when the mow has a HOC, then
  `ToolBadges`. Omit the row when both are absent. No temperature chip on Home.

Accessibility label: "Last mow, {date}, {duration}. Opens details."

### 4. All time card

`Card`, not pressable as a whole, `gap: spacing.md`.

- Eyebrow `ALL TIME`.
- Three `StatRing`s in a row, `justifyContent: 'space-between'`: mows, hours, sq ft.
  Props for each: `size={80}`, `strokeWidth={6}`, `valueFontSize={typography.titleLarge}`,
  `gap={spacing.sm}`. Full ring in `colors.primary` (no `progress`): on Home the ring is a badge,
  not a meter.
- One text link under the rings, centered, `typography.bodySmall` weight 600 `colors.primary`,
  minimum 44 pt touch height: `See all stats`, pushes `Statistics`.

Each ring gets an accessibility label: "{value} {label} all time".

## States

"Mowed this week" means `isoWeekIndex(lastMow.startedAt) === isoWeekIndex(now)`, the same
function the streak uses, so the pill and the number can never disagree. "In progress" comes from
`useInProgressTimer()` (running or paused).

| State | Number | Status pill | Best line | Primary button |
|---|---|---|---|---|
| Mowed this week | streak | `Mowed this week` (good news) | see below | `Share last mow` |
| Streak at risk (streak >= 1, not mowed this week) | streak | `Mow this week to keep it` | see below | `Start a mow` |
| Streak lapsed (streak 0, has mows) | `0` | `Mow this week to start a new streak` | see below | `Start a mow` |
| Mow in progress (any streak) | streak | `Mowing now` (good news) | see below | hidden |
| No lawn drawn | as above | as above | as above | as above |
| Empty (no mows) | separate layout | | | `Start a mow` |
| Loading | blank ground | | | |
| Error | shared `ErrorState` | | | `Retry` |

Best line, from `stats.longestStreakWeeks`:

- `longest > current`: `Best - {longest} weeks` (`1 week` when longest is 1).
- `longest === current` and current >= 2: `Personal best`.
- Otherwise: omit the line.

Button behavior:

- `Start a mow`: `navigation.navigate('Timer')`.
- `Share last mow`: build `buildShareCardModel(lastMow, property.zones, mows)` and open
  `ShareCardModal`, the same path Mow Detail uses. Base share card, free.

No lawn drawn (`totalAreaSqFt(property.zones) === 0`): the sq ft ring renders gated, never a
dash or a null. Pass `progress={0}` and `trackColor={colors.track}` with `value=""`, so only the
empty track draws. The card's text link becomes `Draw your lawn to unlock sq ft` and navigates to
the Lawn tab. The last mow meta line shows duration only.

Mow in progress: `contentContainerStyle.paddingBottom` grows to `spacing.xxl + 56` so the last
card clears the floating banner.

Empty (no mows): no card. Centered column on the ground, `padding: spacing.xl`, `gap: spacing.sm`.

- Title `Log your first mow`: `typography.heading` weight 700 `colors.ink`, centered.
- Body `Start the timer when the mower starts. Your streak starts at one.`: `typography.body`
  `colors.textSecondary`, centered.
- `Button` primary, `fullWidth`, `Start a mow`, `marginTop: spacing.sm`, navigates to `Timer`.

Loading stays a blank ground (flash avoidance, unchanged). Error stays the shared `ErrorState`
with its current copy (`Couldn't load` / `Something went wrong. Please try again.` / `Retry`).

## Exact copy

All ASCII. Separator is " - ".

| Where | String |
|---|---|
| Hero label | `WEEK STREAK` (source string `week streak`, uppercased by style) |
| Status pills | `Mowed this week` / `Mow this week to keep it` / `Mow this week to start a new streak` / `Mowing now` |
| Best line | `Best - {n} weeks` / `Best - 1 week` / `Personal best` |
| Buttons | `Start a mow` / `Share last mow` |
| Card eyebrows | `LAST MOW` / `ALL TIME` |
| Ring labels | `mows` / `hours` / `sq ft` |
| Card links | `See all stats` / `Draw your lawn to unlock sq ft` |
| Empty | `Log your first mow` / `Start the timer when the mower starts. Your streak starts at one.` |

Durations on Home use a new short formatter, `formatDurationShort` in `src/mow/format.ts`:
under one hour `42 min`; one hour or more `1 h 12 min`; under one minute `<1 min`. The log and the
timer keep `HH:MM:SS`. A clock readout belongs on a timer, not on a summary.

## Tokens

Used on Home: `ink`, `primary`, `primaryPressed` (button pressed), `textSecondary`, `textMuted`,
`surface`, `background`, `border`, `textOnColor`, plus one new token:

- `colors.track: '#D5D4D8'`: the unfilled ring track. `border` was doing two jobs (hairlines and
  ring track), so it splits. `StatRing`'s `trackColor` default changes from `colors.border` to
  `colors.track`.

One token value changes:

- `colors.border: '#E2DDD5'` becomes `'#E2E1E5'`. The current value is a warm neutral left over
  from the cream ground, and the palette rule is no warm neutrals. Same lightness, cool cast,
  31 call sites, no layout change.

No gradient anywhere on Home. No `greenLight` on Home's white surfaces.

## Decisions on the open questions

1. Dominant action on populated Home: yes, one, in the hero, and it swaps with the week
   (`Start a mow` until this week has a mow, `Share last mow` after). Starting drives mows logged;
   sharing is the reward for having done it.
2. Card elevation on white: border, 1 px `colors.border`, no shadow. `shadows.floating` keeps one
   job, floating chrome (MOW button, in-progress banner). Hierarchy comes from the hero having no
   card, not from depth.
3. Selected-chip fill: `colors.primary` fill with `colors.textOnColor` text (7.5:1). Filled means
   chosen, and light surfaces take `primary`. The current `greenLight` fill with ink text goes.
   Applies to `ChipRow`, `ToolTypePicker`, `ZonePicker`, `SegmentedControl`. Home has no selectable
   chips; listed here because the question was parked on this pass.
4. Ring number size: `typography.titleLarge` (20) weight 700 in an 80 pt ring on Home. `142k` and
   `16.4` fit with room; `StatRing` defaults stay as they are for other callers.
5. StatRing empty-track visibility on white: new `colors.track` (`#D5D4D8`). The warm `border`
   value disappeared on white; the track is still quiet on purpose because the number carries the
   information, not the track.
6. MOW button ring: 2 px `colors.greenLight` ring (inside stroke) on the `primary` fill. `primary`
   on the ink tab bar is 1.9:1 and the button was melting into the bar; `greenLight` on ink is
   5.6:1 and matches the active tab tint. Dark chrome takes `greenLight`.

Same rule, same fix, in the in-progress banner: the live pip becomes `colors.greenLight`, and the
`Finish` pill becomes `greenLight` fill with `colors.ink` text.

## What changes from today

| Today | After |
|---|---|
| Streak number inside a `Card` | On the ground, no card |
| No status under the streak; only a line at streak 0 | Status pill in every state, plus best-streak line |
| No action on populated Home | One primary button: `Start a mow` or `Share last mow` |
| Last mow area shows the whole lawn | Shows the area that mow covered (`coveredAreaSqFt(lastMow.zoneIds, property.zones)`) |
| Last mow duration `00:42:10` | `42 min` |
| Last mow card has no tap affordance and no chips | Chevron, HOC chip, tool badges |
| Card labeled `Season totals` over lifetime numbers | Labeled `ALL TIME`, which is what the numbers are |
| Rings 72 pt, value 18 | Rings 80 pt, value 20 |
| Gated sq ft ring shows an em dash | Track-only ring plus `Draw your lawn to unlock sq ft` |
| No route from Home to Statistics | `See all stats` link |
| Empty state: card titled `Welcome to Klippa`, button `Log your first mow` | No card, title `Log your first mow`, button `Start a mow` |
| MOW button: no ring | 2 px `greenLight` ring |
| Banner pip and Finish pill in `primary` on ink | `greenLight` |
| `border` warm `#E2DDD5`, also used as ring track | `border` cool `#E2E1E5`; new `track` token |

## Build notes for the app track

- Files: `src/home/HomeScreen.tsx` (+ test), `src/mow/format.ts` (+ test), `src/theme/colors.ts`,
  `src/components/StatRing.tsx`, `src/navigation/RootTabs.tsx`, `src/mow/MowInProgressBanner.tsx`,
  and the four chip components for decision 3. No native changes, no storage changes.
- `HomeScreen.test.tsx` asserts `Welcome to Klippa` and `Season totals`; both strings go.
- Tests to add: each row of the state table renders the right pill and button; the gated ring
  renders no value and the unlock link; `formatDurationShort` boundaries (59 s, 60 s, 59 min,
  60 min); the share button opens the modal for the newest mow.
- Derive "now" once per render and pass it to both `deriveStats` and the this-week check.
- Not in this spec: tab bar icons, the nav header, "Log a past mow", dormant-season streak copy.
  The last two are waiting on Kent in the digest; when the dormant rule lands, the at-risk and
  lapsed pills need a dormant variant.

## Look at these on a real phone first

Agent sessions cannot run a device, so none of this is verified on one.

- The 72 pt streak number sitting on the ground with the pill under it (typography bit us before).
- The 2 px ring on the lifted MOW button against both the white content and the ink bar.
- `142k` at 20 pt inside the 80 pt ring at the largest Dynamic Type size.
- The last card clearing the MOW button and the in-progress banner on an iPhone SE.
