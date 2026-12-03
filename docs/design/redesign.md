# Klippa redesign spec

Status: ready to build in phases (design track, 2026-12-02). Approved by Kent in a live session
the same day (D-094, D-095). This file is the source of truth for the app redesign. It replaces
`docs/design/home.md`, which is kept only as history.

Figma (editable, variables bound): https://www.figma.com/design/ozY93vYzJDWc5RFf2V29aY

- Page `00 Components`: TabBar (51:138), Header/Wordmark (51:139), Header/Title (51:149),
  Header/Large (51:155), Button/Primary (51:158), Button/Secondary (51:161), Button/Text (51:164),
  LawnArt (57:38).
- Page `03 Home states`: section 50:478.
- Page `04 App screens`: sections 56:498, 56:499, 56:500, 58:316, 59:418, 60:435.
- Pages `01 Review` and `02 Explorations` are the September record. Do not edit them.

Frames are 393 x 852 and set in Inter because SF Pro does not render in Figma. The app keeps the
system font. Sizes, weights, spacing, and colors are exact; glyph widths are not. Photos are flat
green placeholders.

Read `claude/phase2-home-design-handoff.md` (project doc) for the September reasoning and its
"Explicitly rejected" list. Nothing on that list comes back: no borders on card stacks, no green
hairlines, no ink tab bar, no icons-only tab bar, no Home without its in-canvas action.

## Principles

1. One hero per screen. One filled button per screen. Everything else is quiet.
2. Data as celebration: the number the user earned is the biggest thing on the screen.
3. Engaging, not loaded: optional detail lives in one card or behind `Edit`. No new data is
   collected for this redesign; every value comes from fields the app already stores or derives.
4. The gradient (`#2E5E43` to `#66B287`) is for celebration and the mark only: a full streak
   ring, the share card wordmark, the splash. Never a control, never a container.
5. Copy is ASCII only. Separator is " - ". Temperature reads `58F`.
6. Derived stats with a data dependency get a gate and an unlock hint, never a null or a bare dash.

## Tokens

Change in `src/theme/colors.ts`:

| Token | Value | Job |
|---|---|---|
| `background` | `#F4F4F5` (was `#FFFFFF`) | the ground every screen sits on |
| `surface` | `#FFFFFF` | cards and sheets; a card is a plane by value, no border, no shadow |
| `track` (new) | `#D9D9DA` | ring track, zero-week chart stubs, sheet grabber, progress track |
| `hairlineOnSurface` (new) | `#E2E1E2` | 1 px rules and dividers inside white cards |
| `hairlineOnGround` (new) | `#D9D9DA` | 1 px rules directly on the ground |
| `primaryTint` (new) | `#EAEFEC` | active tab capsule, numbered step badges |
| `outline` (new) | `#D1D0D2` | outline pills, unselected chips, secondary button edge |
| `stripeLight` (new) | `#94C9AB` | light stripe in LawnArt (dark stripe is `greenLight`) |
| `lawnFill` (new) | `#B9C7C0` | flat lawn outline fill (Profile avatar) |

Unchanged: `ink`, `primary`, `greenLight`, `primaryPressed`, `textSecondary`, `textMuted`,
`destructive`, `scrim`. `border` loses its consumers as screens migrate; delete it when the last
one goes. One token, one job: do not reuse `track` for hairlines even though the hex matches
`hairlineOnGround` today.

Type scale additions in `src/theme/typography.ts`: `eyebrow` 13 (regular, uppercase,
letterSpacing 1), `statValue` 22, `heroValue` 40, `detailValue` 48, `timer` 88, `largeTitle` 30.
Settle `timer` and `largeTitle` on a physical device before merging the phase that uses them.

Radii: cards `radii.lg` (12), buttons and inputs `radii.md` (10), pills and chips `radii.pill`.
Screen padding `spacing.lg` (16). Card padding 20. Gap between cards 16 (12 on Log and Lawn).

## Shared components

- **Card**: `surface` fill, radius 12, padding 20, no border, no shadow. Replaces bordered cards.
- **Eyebrow**: 13 regular uppercase `textSecondary`, letterSpacing 1.
- **StatRow**: 2 to 4 equal cells divided by 1 px vertical rules 34 tall. Value semibold `ink`,
  label 13 `textSecondary`, centered. Used on Home, Mow detail, Statistics, Profile, Mow saved.
- **Pill (outline)**: 12 medium, padding 9 x 4, 1 px `outline` edge, `ink` text. Carries
  information (HOC, temp, tools, grass type, power source). Status pills on Home use a `primary`
  edge and text when the state is good and the neutral style when it needs the user.
- **Chip (selectable)**: 14 medium, padding 14 x 8. Selected is `primary` fill with white text;
  unselected is the outline style. One component for tools, zones, brands, hardiness zones.
- **Segmented**: `background` trough, radius 10, padding 3; selected segment is `surface`,
  semibold. Used for equipment type, power source, drive type.
- **Button**: Primary (`primary` fill, white 16 semibold, height 50, radius 10), Secondary
  (`surface` fill, `outline` edge, `ink` text), Text (no fill, `textSecondary`). Add `secondary`
  and `text` variants to `src/components/Button.tsx`; retire `pill`.
- **Header/Wordmark** (Home only): the wordmark artwork at 22 pt, flat `primary`, centered. Needs
  a mark-only variant of `Wordmark.tsx` (viewBox `0 0 1080 194`, tagline dropped) and
  `accessibilityLabel="Klippa"`.
- **Header/Large** (Log, Lawn): 30 bold title, left aligned, on the ground.
- **Header/Title** (pushed screens): back chevron, 17 semibold centered title, optional text
  action on the right in `primary`.
- **TabBar**: floating pill, 369 x 64, inset 12, radius 32, 16 above the bottom edge. Five equal
  tabs in today's order: Home, Profile, Mow, Log, Lawn. Filled 24 pt icons hand-rolled with
  `react-native-svg`: house, person, striped disc (Mow), two stacked cards (Log), lawn polygon.
  Active tab: `primaryTint` capsule, `primary` icon and semibold label. Inactive: `ink` icon and
  medium label, not grey. The Mow disc is always `primary` with `stripeLight` stripes. Labels 11.
  The raised center MOW button is retired. Phase 1 ships the pill at 96 percent white with a soft
  shadow; the 72 percent white over a 26 pt blur arrives with `expo-blur` in the native batch.
  A floating bar takes no layout space: every tab screen needs bottom padding of about 110.
- **LawnArt**: the user's zones drawn from their stored vertices, filled with 45 degree mowing
  stripes (`stripeLight` base, `greenLight` bands) and a 2 px `primary` outline. Build with
  `react-native-svg` using a `ClipPath` per zone. Normalize the polygon to the box with uniform
  scale and padding; never distort. No lawn drawn means no LawnArt (see each screen's fallback).
- **StreakRing**: number inside a ring. Binary: a full gradient ring when the current week has a
  mow, an empty `track` ring when it does not. No partial arcs, no denominator.
- **Sheet**: `surface`, top radius 24, grabber 36 x 5 in `track`, padding 24, over `scrim`.

## Global behavior changes (all approved)

1. Durations read `MM:SS` under an hour (`42:18`, timer starts at `00:00`) and `H:MM:SS` from one
   hour. One helper in `src/mow/format.ts`; the share card, Log, Home, timer, and banner all use it.
2. Mow is a tab screen. Tapping the Mow tab shows the record screen with the tab bar visible. Cold
   start with a mow in progress opens on the Mow tab.
3. `Finalize` is renamed `Finish` everywhere. The idle `Stats` link on the timer is removed.
4. Mow detail is read-first. The edit form moves behind `Edit`.
5. After a save the user lands on `Mow saved`, not the Log.
6. The onboarding alert says `Welcome to Klippa` and points to the Lawn tab, not Stats.

## Screens

### Home (frames 50:2, 50:66, 50:130, 50:194, 50:258, 50:322, 50:386)

Top to bottom: Header/Wordmark, hero card, primary button, `ALL TIME` stat row on the ground.

Hero card: eyebrow `LAST MOW`; duration 40 bold; meta `Nov 28 - 6,200 sq ft` (area is what that
mow covered, and the segment is dropped when no lawn is drawn); status pill; StreakRing 68 with
label `wk streak` on the right. The whole card opens Mow detail for the newest mow.

| State | Ring | Status pill | Button |
|---|---|---|---|
| Mowed this week | full gradient | `Mowed this week` (primary) | `Share last mow` |
| Streak at risk (last week mowed, this week not) | empty track, streak number | `Mow to keep your streak` (neutral) | `Start mow` |
| Streak lapsed (streak 0) | empty track, `0` | `Start a new streak` (neutral) | `Start mow` |
| Mow in progress | empty track | `Mowing now` (primary) | none; the banner carries `Finish` |
| No lawn drawn | as above | as above | as above; sq ft cell shows `--` in `textMuted` with the link `Draw your lawn to unlock sq ft` under the row |
| Empty (no mows) | empty track, `0` | none | `Start mow`; hero reads `NO MOWS YET` / `Log your first mow` / `Start the timer when the mower starts. Your streak starts at one.`; no stat row |
| Error | | | ErrorState centered, tab bar stays |

`Start mow` switches to the Mow tab. `Share last mow` opens the share sheet for the newest mow.
`ALL TIME` cells: mows, hours (1 decimal), sq ft (compact). The in-progress banner is an ink
capsule floating 10 above the tab bar: `greenLight` pip, `MOWING` or `PAUSED`, elapsed time,
`Finish` pill in `greenLight` with `ink` text. Tapping the bar opens the Mow tab.

### Mow (record) (54:4, 54:41, 54:80)

No header, no cards. Centered: status line (13 semibold uppercase, letterSpacing 1.5, with a pip
when live or paused), elapsed time at 88 bold, one sub line. Controls sit above the tab bar.

| State | Status | Sub line | Controls |
|---|---|---|---|
| Ready | `READY TO MOW` | `Last mow 5 days ago` (same relative wording as Profile; omitted with no mows) | one 112 pt `primary` circle `Start`; hint `Keep your phone or watch on you so we can count steps.` |
| Mowing | `MOWING` with a `primary` pip | `Started 9:14 AM` | one 112 pt `ink` circle `Pause` |
| Paused | `PAUSED` with a `textMuted` pip | `Time is not counting` | 100 pt `surface` circle `Resume` with an `outline` edge, and 100 pt `primary` circle `Finish` |

`Finish` opens Save mow. The first-mow sheet (59:492) keeps its three steps; step 3 now matches
the button: `Tap Finish, then Save.` Button `Got it`.

### Save mow (54:115)

Header/Title `Save mow`. Cards in order:

1. Summary: eyebrow `NOV 28 - SATURDAY`, duration 40 bold, meta `Whole lawn - 6,200 sq ft`
   (or the selected zone names; area dropped with no lawn).
2. Photos: `Before` and `After` tiles side by side, 132 tall. Empty tile is `background` with
   `+` and `Add before` or `Add after`. Filled tile shows the photo with a white tag. Caption:
   `Your After photo becomes the background of your share card.`
3. Optional details, rows divided by hairlines: `Height of cut` with a round stepper (and the
   existing info alert), `Clippings bags` with an `Add` pill that becomes a stepper, `Tools`
   chips, `Zones covered` chips (2 or more zones only), `Notes` with placeholder `How did it go?`.

Then `Save mow` (primary) and `Discard` (text). All existing validation, alerts, prefills, and the
short-mow confirm are unchanged.

### Mow saved (58:317) - new step, approved

Shown once after a successful save. Centered: StreakRing at 156 with the new streak number, full
gradient; `WEEK STREAK`; title `Mow saved` 32 bold; one line of copy; optional best-pace pill; a
card with a 3-cell StatRow (time, sq ft, miles; a cell is omitted when its data is missing);
`Share mow` (primary) and `Done` (text). `Done` goes to the Log tab.

- Copy: streak 1 is `Your streak starts now.` Otherwise `N weeks in a row. Your lawn is on a run.`
- `Best pace yet - 147 sq ft/min` (primary outline pill) shows only when a lawn is drawn, at least
  3 earlier mows have a pace, and this mow's sq ft/min beats all of them. Reuse the share card's
  best-rate calculation.
- The third-mow "Trace your lawn?" nudge, when due, is shown from `Done`, not on top of this screen.

### Mow detail (55:81, no photo 58:345)

Header/Title with the mow date and `Edit`. Read view:

1. Hero. With an After or Before photo: the photo, 220 tall, radius 12, with a `Before` / `After`
   toggle (only when both exist). With no photo: a white card with LawnArt of the zones this mow
   covered, caption `Whole lawn - Front, Back`, and the link `Add a photo`. With no photo and no
   lawn: no hero.
2. Summary card: eyebrow `MOW TIME`, duration 48 bold, `Saturday - started 9:14 AM`, then two
   StatRows: sq ft, sq ft/min, height of cut; steps, miles, bags. A cell appears only when its
   value exists; a row with no cells is dropped.
3. Details card: `Weather` `58F - Clear`, `Zones`, `Tools` as pills, `Notes`. Rows with no data
   are dropped.
4. `Share mow` (primary).

`Edit` opens the existing edit form restyled like Save mow (date, time, duration, then the same
optional details) with `Save changes` and a red text action `Delete mow`. No frame is drawn for
it; follow Save mow.

### Log (55:156, empty 55:281)

Header/Large `Log`. Month groups: eyebrow `NOVEMBER 2026` with the count `4 mows` on the right.
Feed card: eyebrow `NOV 28 - SATURDAY`; three stats (20 bold value, 12 label): time, sq ft, miles
(omit a stat with no data); After photo 150 tall when present; a pill row (HOC, temp, tools); one
line of notes when present. No `No notes` filler. Tapping opens Mow detail.

Empty: `No mows yet`, `Start the timer to log your first mow.`, `Start mow` (primary).

### Statistics (56:145, new user 56:225)

Header/Title `Statistics`.

1. Chart card, eyebrow `LAST 12 WEEKS`: headline `4 week streak` 26 bold with `Longest 12 weeks`
   under it; on the right `42 min` over `this week`. Twelve bars of minutes mowed per ISO week
   (Monday based, the same weeks the streak uses), 4 px rounded tops, 6 px gaps. The current week
   is `primary`; earlier weeks are `primary` at 38 percent; a week with no mow is a 3 px `track`
   stub. Axis labels: the first week's date on the left, `This week` on the right. One series, no
   legend, no gridlines. Build with `react-native-svg`.
2. `LIFETIME`: mows, hours; sq ft mowed, sq ft/min. Without a lawn the second row is replaced by
   `Draw your lawn to unlock area and efficiency.` and a Secondary button `Draw your lawn`.
3. `HABITS`: days between mows, mows / week (30d); average HOC, most-used tool with `most used -
   23 mows`. While gated: a 3 segment progress bar, `1 of 3 mows`, and the existing hint copy.
   Each gate keeps today's threshold.
4. Lawn row: `LAWN AREA` `6,200 sq ft` with `Manage zones` (to the Lawn tab).

### Profile (56:284)

No title bar. Identity row: 64 pt white circle with the flat lawn outline (`lawnFill`, `primary`
edge; a plain circle with no lawn), name 26 bold, the location line with an `Edit` link that
opens the location sheet (60:510). A 4 cell StatRow on the ground between hairlines: mows, hours,
wk streak, miles (miles omitted without activity, with today's hint under the row). A list card:
Statistics, Mows, My Lawn, Garage with today's live subtitles (fix `1 mows`). A second card: `Send
feedback`.

### Lawn (56:378, empty 56:449)

Header/Large `Lawn`. Hero card: LawnArt in a 150 tall `background` panel with a white name tag on
each zone, then `TOTAL LAWN AREA`, the area at 32 bold, `2 zones`. One card per zone: name and
area on the first line; grass type pill on the left and `Retrace` (primary) and `Delete`
(textSecondary) on the right. Then `Add zone` (secondary) and an `Equipment garage` row with the
piece count. Editing the zone name and grass type happens by tapping the card; keep today's
inline controls inside it.

Empty: dashed zone outlines in the panel, `Draw your lawn`, the existing explainer, and a primary
`Draw your lawn`. The garage row stays.

### Lawn drawing (59:469)

Map unchanged. Chrome becomes floating white controls with the tab bar's shadow: `Cancel` pill top
left, status pill top right (`6,200 sq ft` bold plus `6 points`), and a 369 x 64 bottom bar with
`Edit points`, `Redraw`, and a `primary` capsule `Save lawn`. While drawing the bar holds `Draw`,
`Undo`, and `Done` in the same slots. The polygon keeps a white 3 px outline and white handles.
Never change a `ShapeSource` id across a state transition.

### Garage (59:419) and equipment form (60:436)

Garage: Header/Title. Eyebrow per type, one card per piece (name, `Brand Model` when a nickname
is set, pills for power source and drive type, chevron), then `Add equipment` (primary).
Form: one card with Segmented `Type`, `Brand` input plus wrapping brand chips, `Model`,
`Nickname`, Segmented `Power source`, Segmented `Drive type` (mowers only), then `Save equipment`.
Edit mode adds the red text action `Delete equipment`.

### Share card (58:457, with photo 60:553)

1080 x 1080. No photo: white card, gradient wordmark top left, date top right, LawnArt centered,
`MOW TIME` and the duration at 156 bold, a hairline, a 3 cell StatRow (sq ft, sq ft/min, temp),
then tools on the left and `getklippa.com` in `primary` on the right. With no lawn, the LawnArt
slot is dropped and the duration moves up. With an After photo: the photo fills the card under a
35 percent black scrim, all text is white, the stats are left aligned, and the white wordmark and
URL sit at the bottom. Cells with no data are omitted. The base card stays free.

## Build phases for the app track

Each phase is one PR, reviewed cold, flagged in the digest as a risky UI change. Phases 1 to 5 are
JS only.

1. Foundation and Home: tokens, type scale, duration helper, Card, StatRow, Pill, Chip, Button
   variants, headers, the opaque pill TabBar with new icons and bottom padding on every tab
   screen, Mow as a tab, StreakRing, Home in all states, banner restyle, ASCII copy fixes.
2. Record and save: Mow record states, first-mow sheet, Save mow, Mow saved.
3. Log and Mow detail read view, edit form restyle.
4. Statistics with the chart, Profile, location sheet, Lawn with LawnArt.
5. Share card, Garage, equipment form, lawn drawing chrome.
6. Native batch (one build): `expo-blur` for the tab bar, `expo-application` for the build number
   in feedback, app icon wiring, splash to `#F4F4F5`, and analytics if it is ready.

Tests per phase: every state table above renders the right copy and controls; cells and rows are
omitted when data is missing; gates show hints, never nulls; the duration helper at 0, 59:59, and
1:00:00; streak ring full or empty by current-week rule.

## Look at these on a real phone first

- The 88 pt timer and the 40 and 48 pt durations (typography has bitten before).
- The floating tab bar over scrolling content, and the last row of every screen clearing it.
- The tab bar and in-progress banner together on a small phone.
- LawnArt for an odd-shaped or very thin lawn.
- The After photo share card with a bright photo (white text contrast).
