# Klippa redesign spec

Status: ready to build in phases (design track, 2026-12-02). Approved by Kent in a live session
the same day (D-094, D-095). This file is the source of truth for the app redesign. It replaces
`docs/design/home.md`, which is kept only as history.

Amended 2026-12-27: the Home section below is replaced by `docs/design/bold-home.md` (D-131).

Amended 2026-12-14 (design track): the Before you mow card on the Mow tab (D-113).

Amended 2026-12-12 (design track): local-time weeks (D-109) and the dormant-season streak rule
(D-110) as built on 2026-12-11; the usage data switch shipped as specified (#138).

Amended 2026-12-10 (design track): the usage data switch on Profile, and the `Log a past mow`
button and Save mow variant as built on 2026-12-09.

Amended 2026-12-09 (design track): `docs/design/pre-emergent.md` specifies the third job
(`Pre-emergent`), the Season Opener, and the reminder. It amends Save mow, Mow edit, Mow saved,
Mow detail, Log, Home (the season row), and the share card here; read it with this file.

Amended 2026-12-08 (design track): adds the Season Recap card (App track item 1), which reuses
the share card layout, with an entry card on Statistics and a row on Home.

Amended 2026-12-07 (design track): the spec now matches what phases 1 to 4 shipped, covers leaf
cleanup (D-096, D-100) on every screen that shows a session, and specifies phase 5 (share card,
Garage, equipment form, lawn drawing) state by state. Where a built screen and this file
disagree, this file wins and the difference is listed under "Corrections to built screens".

Figma (editable, variables bound): https://www.figma.com/design/ozY93vYzJDWc5RFf2V29aY

- Page `00 Components`: TabBar (51:138), Header/Wordmark (51:139), Header/Title (51:149),
  Header/Large (51:155), Button/Primary (51:158), Button/Secondary (51:161), Button/Text (51:164),
  LawnArt (57:38).
- Page `03 Home states`: section 50:478.
- Page `04 App screens`: sections 56:498, 56:499, 56:500, 58:316, 59:418, 60:435, and 62:439
  (phase 5 states and leaf cleanup, added 2026-12-07).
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
| `placeholderStroke` (phase 4) | `#8B888F` | dashed outline of something not drawn yet (empty Lawn hero) |
| `chartBarPast` (phase 4) | `#B0C2B8` | an earlier week's bar on the 12 week chart (`primary` at 38 percent, flattened over white) |
| `tabBarSurface` (PR #107) | white at 72 percent | the wash over the tab bar blur, and over nothing else |
| `photoControl` (phase 3) | `ink` at 60 percent | trough of a control laid over a photo (Before / After toggle) |
| `mapChrome` (phase 5, new) | `#FFFFFF` | floating controls and the ring line over the satellite map on Lawn drawing |
| `onPhoto` (phase 5, new) | `#FFFFFF` | text and the wordmark on the photo share card |
| `onPhotoSecondary` (phase 5, new) | white at 85 percent | labels on the photo share card |
| `photoScrim` (phase 5, new) | black at 35 percent | the dim over the After photo on the share card |

Unchanged: `ink`, `primary`, `greenLight`, `primaryPressed`, `textSecondary`, `textMuted`,
`destructive`, `scrim`. `border` loses its consumers as screens migrate; delete it when the last
one goes. One token, one job: do not reuse `track` for hairlines even though the hex matches
`hairlineOnGround` today.

Type scale additions in `src/theme/typography.ts`: `eyebrow` 13 (regular, uppercase,
letterSpacing 1), `statValue` 22, `heroValue` 40, `detailValue` 48, `timer` 88, `largeTitle` 30.
Settle `timer` and `largeTitle` on a physical device before merging the phase that uses them.
Added as built: `feedValue` 20, `sheetTitle` 24, `celebrationTitle` 32 (phases 2 and 3);
`chartHeadline` 26, `profileName` 26, `chartSideValue` 17, `zoneName` 17, `lawnTotal` 32 (phase 4).
All stand. The share card has its own scale (see Share card); those sizes are canvas pixels,
not points, and stay local to the card.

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
  The raised center MOW button is retired. Surface (shipped in PR #107): a blur of whatever
  scrolls beneath the bar (`expo-blur`, `tint="light"`) under the `tabBarSurface` wash, with the
  `shadows.tabBar` shadow. The blur and wash sit in their own clipped layer so the pill keeps
  its shadow. `TAB_BAR_BLUR_INTENSITY` is 60, a starting value for the drawn 26 pt blur: it is
  tuned from Kent's device notes, in steps of 10, and nowhere else. The test is that an 11 pt
  label stays readable over an After photo and over an `ink` row. With Reduce Transparency on,
  the bar must read as solid white; if iOS does not swap the blur for a fill by itself, read
  `AccessibilityInfo.isReduceTransparencyEnabled` and drop the blur for `surface`.
  A floating bar takes no layout space: every tab screen pads its content by
  `useTabBarClearance()` (110, plus 62 while the in-progress banner shows).
- **LawnArt**: the user's zones drawn from their stored vertices, filled with 45 degree mowing
  stripes (`stripeLight` base, `greenLight` bands) and a 2 px `primary` outline. Build with
  `react-native-svg` using a `ClipPath` per zone. Normalize the polygon to the box with uniform
  scale and padding; never distort. No lawn drawn means no LawnArt (see each screen's fallback).
  Built on one 320 wide box, 12 padding, 9 px stripe bands.
  Name tags (Lawn hero only): white pill, 11 semibold `ink`, padding 9 x 3, one line, cut with
  an ellipsis at 132 wide. Placement, in this order:
  1. Anchor. The tag is centered on the point inside the zone that is farthest from its edges
     (the pole of inaccessibility), not on the middle of the bounding box. On a rectangle the
     two are the same point; on an L, a U, or a zone wrapped around a house the tag lands on
     grass in the widest part. Find it with a grid search over the fitted polygon: sample a 24
     x 24 grid over the bounding box, keep the points inside the ring, take the one with the
     largest distance to the nearest edge. A pure function in `lawnArtGeometry.ts`, no
     dependency.
  2. Clamp. Shift the tag so its whole box sits at least 6 inside the panel on every side.
  3. Collide. Place tags from the largest zone to the smallest. A tag whose box would overlap
     one already placed is not drawn. Nothing is lost: every zone's name is on its card
     directly below.
  A zone too small to hold its tag still gets one (the tag may overhang the outline; that
  reads as a label, which it is).
- **Weeks and the streak** (D-109, D-110): every week in the app (streak, ring, chart) runs
  Monday 00:00 to Monday 00:00 in the phone's local time. A week whose Thursday falls in
  December through March is dormant: empty, it neither counts nor breaks a streak; with a
  session it counts as usual. The season opener still restarts the current streak
  (`pre-emergent.md`). Copy never explains the rule beyond the Home pill
  `Streak on hold for winter`.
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
| Streak at risk (last week mowed, this week not) | empty track, streak number | `Mow to keep your streak` (neutral); in a dormant week (D-110) `Streak on hold for winter` | `Start mow` |
| Streak lapsed (streak 0) | empty track, `0` | `Start a new streak` (neutral) | `Start mow` |
| Mow in progress | empty track | `Mowing now` (primary) | none; the banner carries `Finish` |
| No lawn drawn | as above | as above | as above; sq ft cell shows `--` in `textMuted` with the link `Draw your lawn to unlock sq ft` under the row |
| Empty (no mows) | empty track, `0` | none | `Start mow`; hero reads `NO MOWS YET` / `Log your first mow` / `Start the timer when the mower starts. Your streak starts at one.`; no stat row |
| Error | | | ErrorState centered, tab bar stays |

`Start mow` switches to the Mow tab. `Share last mow` opens the share sheet for the newest mow.
`Log a past mow` (Button/Text, `textSecondary`, full width, 8 under the filled button) sits
under the filled action in every state but `Mow in progress`, the empty state included. It
opens Save mow in its past-session variant (see Save mow). Built 2026-12-09 without a frame;
this is the spec of record.
That slot under `ALL TIME` is the season row: the Season Recap row from Dec 1 to the end of
Feb, or the pre-emergent reminder from Jan 1 (priority table in `pre-emergent.md`).
`ALL TIME` cells: mows, hours (1 decimal), sq ft (compact). The in-progress banner is an ink
capsule floating 10 above the tab bar: `greenLight` pip, `MOWING` or `PAUSED`, elapsed time,
`Finish` pill in `greenLight` with `ink` text. Tapping the bar opens the Mow tab.

### Mow (record) (54:4, 54:41, 54:80)

No header, no cards. Centered: status line (13 semibold uppercase, letterSpacing 1.5, with a pip
when live or paused), elapsed time at 88 bold, one sub line. Controls sit above the tab bar.

| State | Status | Sub line | Controls |
|---|---|---|---|
| Ready | `READY TO MOW` | `Last mow 5 days ago` (same relative wording as Profile; omitted with no mows) | one 112 pt `primary` circle `Start`; hint `Keep your phone or watch on you so Apple Health can count your steps.` (Apple 2.5.1: name Health as the source) |
| Mowing | `MOWING` with a `primary` pip | `Started 9:14 AM` | one 112 pt `ink` circle `Pause` |
| Paused | `PAUSED` with a `textMuted` pip | `Time is not counting` | 100 pt `surface` circle `Resume` with an `outline` edge, and 100 pt `primary` circle `Finish` |

`Finish` opens Save mow. The first-mow sheet (59:492) keeps its three steps; step 3 now matches
the button: `Tap Finish, then Save.` Button `Got it`.

**Before you mow card** (specified 2026-12-14, D-113; backlog row "Add prompt to take before pic
and put in HOC before too", Prove, v1, S). The moment to take a Before photo is when the mower
starts, and nobody remembers it at Save. So the Mow tab asks then, without holding up the timer.

- When: the Mowing and Paused states, from the moment `Start` is tapped, until `Finish` or
  `Skip`. `Start` still starts the clock at once; nothing gates it. Not shown in Ready, and not
  on `Log a past mow` (no timer there). Shown on every timed mow; there is no counter that stops
  asking, because `Skip` is one tap.
- Where: a Card, 24 under the sub line, full width minus screen padding, above the controls.
  The clock block and the card are centered together in the space above the controls.
- Layout, top to bottom: a row with the eyebrow `BEFORE YOU MOW` on the left and `Skip`
  (Button/Text, 15 medium, `textSecondary`, 44 pt hit area) on the right; 12; a row with the
  photo tile on the left and the height of cut on the right, vertically centered.
- Photo tile: 72 x 72, radius 10. Empty: `background` fill, a `+` 22 in `textSecondary`, and
  `Before` 12 medium under it; `accessibilityLabel` `Take a before photo`. Tapping opens the
  camera straight away (no camera or library sheet: a Before photo is taken now; the library is
  still on Save mow's tile). Filled: the photo, cover crop, with the white `Before` tag
  bottom left; tapping it shows an Alert `Before photo` with `Retake`, `Remove`, `Cancel`.
  Camera denied: the existing `Camera access needed` Alert from `PhotoSlots`.
- Height of cut: the shared `HocField`, as on Save mow, prefilled with the most recent mow's
  height of cut (`mostRecentHoc`), unset (`Set` pill) when no mow has one. The info button and
  its guidance Alert come with it.
- On a phone shorter than 700 pt the tile is 56 x 56. Nothing else changes.
- `Skip` hides the card for the rest of this mow (it does not come back on Pause or relaunch).
  Values already set are kept and still reach Save mow.

What it carries to Save mow: the Before photo fills Save mow's `Before` tile, and the height of
cut set here replaces the last-mow prefill. Both stay editable there. The job is picked at save,
so a session saved as a leaf cleanup or pre-emergent drops the height of cut by the existing
rule (its row is hidden) and keeps the Before photo. Nothing new appears on Mow saved or the
share card; they show what they already show when a mow has these fields.

Persistence (the mow can outlive the app): the in-progress timer state gains three optional
fields, `beforePhotoUri` and `hocInches`, and `beforeSkipped`. Additive (timer envelope v3),
tolerant reads (a malformed field is dropped and dev-logged), chain-tested from v1. A picker's
temp file does not survive a kill, so the photo is copied into the photo store the moment it is
taken, through the mow repository (D-057: screens never touch `PhotoStore`); add a repository
method that stages a photo and one that releases it. Save adopts the staged file. `Discard`, a
`Retake`, a `Remove`, and a dropped or unrecoverable timer each delete it, so no file is left
behind. Unfinished-mow recovery carries both values into its prefilled form.

| State | Card |
|---|---|
| Ready | none |
| Mowing or Paused, not skipped | the card with the tile and height of cut |
| Photo taken | tile shows the photo; card stays (it is the only content besides the clock) |
| Skipped | none for the rest of this mow; values set before `Skip` are kept |
| Staging the photo fails | Alert `Could not save photo` / `Please try again.`; tile stays empty, timer unaffected |
| Timer state write fails | as today (dev-logged); the values live in memory until Finish |

Tests: the card shows in Mowing and Paused and never in Ready; `Skip` survives Pause and a
relaunch; the staged photo and height of cut arrive in Save mow; a leaf cleanup save drops the
height of cut and keeps the photo; Discard, Retake, Remove and a dropped timer delete the staged
file; timer envelope chain v1 to v3.

Look at it on a real phone first: the card and the 112 pt `Pause` circle on a small phone
above the tab bar, and the camera coming back to a running timer.

### Save mow (54:115)

Header/Title `Save mow`. Cards in order:

1. Summary: eyebrow `NOV 28 - SATURDAY`, duration 40 bold, meta `Whole lawn - 6,200 sq ft`
   (or the selected zone names; area dropped with no lawn). Under the meta line, 16 below it,
   the Job chips: `Mow` (default) and `Leaf cleanup`, single choice, the shared Chip. The
   summary card is the right home: the job is what the session was, not an optional detail,
   and it changes every card below it. No label over the chips; the two words explain
   themselves.
2. Photos: `Before` and `After` tiles side by side, 132 tall. Empty tile is `background` with
   `+` and `Add before` or `Add after`. Filled tile shows the photo with a white tag. Caption:
   `Your After photo becomes the background of your share card.`
3. Optional details, rows divided by hairlines: `Height of cut` with a round stepper (and the
   existing info alert), `Clippings bags` with an `Add` pill that becomes a stepper, `Tools`
   chips, `Zones covered` chips (2 or more zones only), `Notes` with placeholder `How did it go?`.

Then `Save mow` (primary) and `Discard` (text). All existing validation, alerts, prefills, and the
short-mow confirm are unchanged.

Past-session variant (`Log a past mow`, and the launch recovery's `Log it manually?` > `Yes`).
Header/Title `Log a past mow`. The summary card is replaced by the `WHEN` card from Mow edit:
`Date` (compact picker, no later than today), `Start time`, `Duration` (numeric, `min`, empty
and required here; prefilled from the recovered timer on recovery), `Job` chips. Photos and
optional details are unchanged. Save checks the duration (1 to 1440 minutes) and that the
session ends before now (`Check the date`, `Check the duration`, form left open); there is no
short-mow confirm. Weather is attached only when the session ended in the last 30 minutes
(the weather service has no history); steps and distance are read from Health for the window.
A recovered mow saved untouched keeps its exact recorded times.

Leaf cleanup (job chip set to `Leaf cleanup`, D-096). The same three cards, with these changes
and no others:

| Row | Mow | Leaf cleanup |
|---|---|---|
| Height of cut | shown | not shown |
| Bags | `Clippings bags` | `Leaf bags` |
| Tools | `Tools` chips | `Method` chips: `Sweeper`, `Blower`, `Mulching mower`, any number |
| Notes accessibility label | `Mow notes` | `Leaf cleanup notes` |
| Button | `Save mow` | `Save leaf cleanup` |
| Save failure alert | `Could not save mow` | `Could not save leaf cleanup` |

Switching the chip back to `Mow` restores the mow rows with whatever was entered before the
switch; nothing typed is thrown away until save. Saving state: the button reads `Saving...`
and both buttons are disabled.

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
- Leaf cleanup: title `Leaf cleanup saved`, button `Share leaf cleanup`, no best-pace pill. The
  StatRow follows the activity-aware rule (D-100, extended here from the Log card so the two
  agree): time, bags, miles. With no bags logged the middle cell falls back to sq ft.
- When the current streak is still 0 after the save (an old-dated session, such as a recovered
  one): the ring is the empty `track` ring with `0`, and the copy reads `Logged. Mow this week
  to start a streak.` (`Logged. Log a session this week to start a streak.` after a leaf
  cleanup).

### Mow detail (55:81, no photo 58:345)

Header/Title with the mow date and `Edit`. Read view:

1. Hero. With an After or Before photo: the photo, 220 tall, radius 12, with a `Before` / `After`
   toggle (only when both exist). With no photo: a white card with LawnArt of the zones this mow
   covered, caption `Whole lawn - Front, Back`, and the link `Add a photo`. With no photo and no
   lawn: no hero.
2. Summary card: eyebrow `MOW TIME`, duration 48 bold, `Saturday - started 9:14 AM`, then two
   StatRows: sq ft, sq ft/min, height of cut; steps, miles, cal, bags (so the second row can
   hold 4 cells). `cal` is Health's active calories, shown only when 1 or more; VoiceOver reads
   `412 calories` (D-138). A cell appears only when its value exists; a row with no cells is
   dropped. When any effort cell came from Health, a caption `Activity from Apple Health`
   (caption, `textSecondary`) sits under the effort stats (Apple 2.5.1).
3. Details card: `Weather` `58F - Clear`, `Zones`, `Tools` as pills, `Notes`. Rows with no data
   are dropped.
4. `Share mow` (primary).

One photo only: no toggle. The photo carries a white tag, `Before` or `After`, in the corner
where the toggle would sit. The toggle itself is a `photoControl` trough, radius pill, with a
`surface` selected segment and white unselected text.

Leaf cleanup: eyebrow `LEAF CLEANUP TIME`; the first StatRow has sq ft only (a leaf cleanup
has no pace and no height of cut); the second reads steps, miles, cal, bags; the Details row is
`Method`, not `Tools`; the button is `Share leaf cleanup`. The header title is the date either
way.

Not found (deleted elsewhere): centered `This mow is no longer in your log.` and a text button
`Back`. Share failure: Alert `Could not open the share card` / `Please try again.`

### Mow edit (route `MowEdit`, no frame; built in phase 3, D-098)

Header/Title `Edit mow` or `Edit leaf cleanup`. `Edit` on Mow detail pushes it; a save pops back
to the read view, a delete pops both and lands on the Log. Cards in order:

1. `WHEN` (eyebrow), four rows divided by hairlines, label left and control right: `Date`
   (native compact date picker), `Start time` (native compact time picker), `Duration` (a
   numeric field, placeholder `40`, followed by `min`), `Job` (the `Mow` / `Leaf cleanup`
   chips).
2. Photos: the Save mow tiles and caption.
3. `OPTIONAL DETAILS`: the Save mow rows, with the leaf cleanup swaps from the Save mow table.

Then `Save changes` (primary; `Saving...` while busy) and `Delete mow` or `Delete leaf cleanup`
(text button in `destructive`). Delete confirm: `Delete this mow?` / `This permanently removes
it from your log.` / `Keep` / `Delete`. Validation alerts: `Check the date` and `Check the
duration`, form left open. A failed write is an Alert with the form left open. Weather and
steps are not editable and do not appear here.

Changing `Job` from `Mow` to `Leaf cleanup` on a saved mow removes its height of cut and tools
when saved. That is a silent loss today. Add a confirm on save when either is set: `Change to
leaf cleanup?` / `This removes the height of cut and tools saved on this mow.` / `Keep as mow`
/ `Change`. No confirm in the other direction (bags are kept, and the methods are three taps
to re-enter).

### Log (55:156, empty 55:281)

Header/Large `Log`. Month groups: eyebrow `NOVEMBER 2026` with the count `4 mows` on the right.
Feed card: eyebrow `NOV 28 - SATURDAY`; three stats (20 bold value, 12 label): time, sq ft, miles
(omit a stat with no data); After photo 150 tall when present; a pill row (HOC, temp, tools); one
line of notes when present. No `No notes` filler. Tapping opens Mow detail.

The third stat is activity-aware (D-100). A mow shows time, sq ft, miles. A leaf cleanup shows
time, bags (`4` over `bags`, `1` over `bag`), miles. A leaf cleanup with no bags logged falls
back to sq ft. A stat with no data is omitted, never a dash. Steps never appear on the card
(steps and miles are one signal); they stay on Mow detail.

Leaf cleanup card: the eyebrow line carries `LEAF CLEANUP` at its right end, same eyebrow
style. The pill row is temp, then its methods (`Sweeper`, `Blower`, `Mulching mower`). No HOC
pill.

Month count: `4 mows`, `1 mow`, `3 mows - 1 leaf cleanup`, `2 leaf cleanups` (a month with
only leaf cleanups names only them).

A card whose photo file is missing drops the photo slot; it never draws an empty block.

Empty: `No mows yet`, `Start the timer to log your first mow.`, `Start mow` (primary). While a
mow is running or paused the button is hidden (the banner already carries the session), as on
Home. Error: ErrorState centered, tab bar stays.

### Statistics (56:145, new user 56:225)

Header/Title `Statistics`.

From Dec 1 to the end of Feb a season card can come first, above the chart (see Season Recap
card).

1. Chart card, eyebrow `LAST 12 WEEKS`: headline `4 week streak` 26 bold with `Longest 12 weeks`
   under it; on the right `42 min` over `this week`. Twelve bars of minutes mowed per week
   (Monday 00:00 local time, D-109, the same weeks the streak uses), 4 px rounded tops, 6 px gaps. The current week
   is `primary`; earlier weeks are `primary` at 38 percent; a week with no mow is a 3 px `track`
   stub. Axis labels: the first week's date on the left, `This week` on the right. One series, no
   legend, no gridlines. Built as flex views, not SVG (D-099): same picture, no measuring
   pass, and the 4 px tops do not stretch. Earlier weeks use the `chartBarPast` token. A bar
   is at least 6 tall when its week has any time. The chart counts every session, leaf
   cleanups included, so it always agrees with the streak above it; the unit stays `min`.
   With no sessions at all the headline reads `0 week streak`, the sub line is omitted (not
   `Longest 0 weeks`), and the right side reads `0 min` over `this week`.
2. `LIFETIME`: mows, hours; sq ft mowed, sq ft/min. Without a lawn the second row is replaced by
   `Draw your lawn to unlock area and efficiency.` and a Secondary button `Draw your lawn`.
3. `HABITS`: days between mows, mows / week (30d); average HOC, most-used tool with `most used -
   23 mows`. While gated: a 3 segment progress bar, `1 of 3 mows`, and the existing hint copy.
   Each gate keeps today's threshold. Below 3 mows the card is one gate with the hint `Log 2
   more mows to unlock averages.` (frame 56:225's longer line is wrong: it promises average
   HOC and most-used tool, which a third mow does not deliver). From 3 mows, average HOC and
   most-used tool each keep their own gate until 3 mows carry the field: `1 of 3 mows with a
   height of cut`, `0 of 3 mows with a tool`. The runner-up tool row is gone for good.
4. Lawn row: `LAWN AREA` `6,200 sq ft` with `Manage zones` (to the Lawn tab).

### Profile (56:284)

No title bar. Identity row: 64 pt white circle with the flat lawn outline (`lawnFill`, `primary`
edge; a plain circle with no lawn), name 26 bold, the location line with an `Edit` link that
opens the location sheet (60:510). A 4 cell StatRow on the ground between hairlines: mows, hours,
wk streak, miles (miles omitted without activity, with today's hint under the row). A list card:
Statistics, Mows, My Lawn, Garage with today's live subtitles (fix `1 mows`). A second card: `Send
feedback`, then, under a hairline in the same card, the usage data switch (below). Rows are the
shared `ListRow` (title, subtitle, drawn chevron), also used for the Lawn garage row.

Usage data switch (App track item 4, approved by Kent 2026-12-07; specified 2026-12-10, D-107).
A row in the feedback card, under `Send feedback` and a `hairlineOnSurface` rule: title `Share
anonymous usage data` (17 regular `ink`), subtitle `Usage events and crash reports. Never
sold.` (13 `textSecondary`), and a native `Switch` on the right where the chevron would be
(`trackColor` on: `primary`; off: the iOS default). The row itself is not a button; only the
switch toggles. `accessibilityLabel` is the title. Under the card, 8 below, on the ground: the
link `What we collect` (13 semibold `primary`), which opens `https://getklippa.com/trust.html`
in the browser, and 16 to its right in the same style `Privacy policy`, which opens
`https://getklippa.com/privacy.html` (Apple 5.1.1(i): the policy itself one tap away; built
#171). Under the links, 8 below, the Health line in 13 `textSecondary` (Apple 2.5.1): `Steps,
distance, and calories on a mow come from Apple Health, with your permission. Klippa never
writes to it.` Under it, 8 below, the weather credit in 13 `textSecondary`: `Weather data by`
[`Open-Meteo.com`] `(CC BY 4.0) and` [`OpenWeather`], the two names in `primary`, each its own
link (separate buttons, so VoiceOver reaches each), opening `https://open-meteo.com/` and
`https://openweathermap.org/`. The row wraps on a small phone; it never truncates. Rename the card component from `FeedbackCard` to `SettingsCard`; no eyebrow, no
new card.

| State | Switch | What the app does |
|---|---|---|
| Never touched (fresh install or upgrade) | on | as today: events and crash reports queue and send |
| Turned off | off | from that moment nothing is queued, `$exception` included; the queue on disk is deleted unsent; the install ID is deleted, so turning it back on starts a new one that cannot be joined to the old events; a request already in flight may still land |
| Turned back on | on | queues from the next event; no event marks the change |
| Off, app relaunched | off | `startAnalytics` does nothing: no `Application Opened`, no flush, no crash hooks sending |
| Saved setting unreadable | off for this launch | fail closed and dev-log; the switch shows off; a tap writes a fresh value |
| Toggle fails to save | flips back | Alert `Could not save setting` / `Please try again.`; nothing else changes |
| Dev build or tests | shows, works | the service is already a no-op outside release builds |

Storage: a new key `@yardwork/analytics/consent`, version envelope `{ v: 1, enabled: boolean }`,
absent means on. Additive, no migration of other keys. Never send an event about the switch:
turning it off is not itself reported.

Site copy, in the same PR (standing rule: the policy and the summary change together). In
`site/privacy.html`, replace `Deleting the app stops all collection.` with: `To stop it, turn
off Share anonymous usage data on the Profile tab. Nothing more is sent from that moment, and
events not yet sent are deleted from your iPhone. Deleting the app also stops all collection.`
In `site/trust.html`, under "How to stop or delete", replace the Usage data line's first
sentence `Deleting the app stops all collection.` with: `Turn off Share anonymous usage data on
the Profile tab, or delete the app.` Keep the rest of both paragraphs. Bump the policy's
effective date to the day it merges.

Location sheet (60:510): the shared Sheet with the line `Shown on your profile. Never tracked.`
under its title, `background` filled fields (radius 10, no border) for Country, State or
Region, and City, and the USDA hardiness zones as one row of chips that scrolls sideways and
opens scrolled to the saved zone. `Clear` (text, `textSecondary`) sits beside Country and
beside State when each has a value; the frame has none, and without it a country cannot be
unset. `Save` (primary; `Saving...`), `Cancel` (text). A failed save is an Alert with the
sheet left open.

### Lawn (56:378, empty 56:449)

Header/Large `Lawn`. Hero card: LawnArt in a 150 tall `background` panel with a white name tag on
each zone, then `TOTAL LAWN AREA`, the area at 32 bold, `2 zones`. One card per zone: name and
area on the first line; grass type pill on the left and `Retrace` (primary) and `Delete`
(textSecondary) on the right. Then `Add zone` (secondary) and an `Equipment garage` row with the
piece count. Editing the zone name and grass type happens by tapping the card; keep today's
inline controls inside it.

Zone editor (inside the card, under a `hairlineOnSurface` rule): eyebrow `NAME` over a
`background` filled field, then eyebrow `GRASS TYPE (OPTIONAL)` over the grass type chips.
Tapping the name line again saves and closes; clearing the field closes without renaming. A
zone with no grass type shows the text link `Add grass type` in `primary` where the pill goes.
A rename, grass type, or delete that fails to save says so in an Alert and leaves the editor
open.

Empty: dashed zone outlines in the panel (`placeholderStroke`), `Draw your lawn`, the existing
explainer, and a primary `Draw your lawn`. The garage row stays. Error: ErrorState, tab bar stays.

### Lawn drawing (closed 59:469; ready to draw 62:440, drawing 62:465, Edit points on 62:493)

Full-screen satellite map, no header, no tab bar. The map, the gesture model, the camera rules,
and the single `ShapeSource` are unchanged: never change a `ShapeSource` id across a state
transition. Only the chrome changes. Today it is dark scrim pills and three loose buttons; it
becomes three floating white controls that share the tab bar's shape and shadow.

Chrome, all `mapChrome` fill with `shadows.tabBar`, no border, no blur (text must hold over any
satellite tile):

- **Cancel pill**, top left: 12 from the left edge, `insets.top + 8`. Height 38, radius pill,
  padding 16, `Cancel` 15 semibold `ink`. hitSlop 8.
- **Status pill**, top right: 12 from the right edge, same top, height 38, padding 16, max
  width 240, one line. Two parts 8 apart: the first 15 bold `ink`, the second 14 regular
  `textSecondary`. Content by state, below.
- **Bottom bar**: the tab bar's box, from the same constants (`TAB_BAR_HEIGHT` 64,
  `TAB_BAR_INSET` 12, `TAB_BAR_BOTTOM_GAP` 16, radius 32), so the bar sits exactly where the
  tab bar sat on the Lawn tab the user came from. Padding 8, three slots spread edge to edge
  (`space-between`). Each slot is a capsule that hugs its label: 44 tall, 18 padding, label 15
  semibold. The primary capsule is 46 tall with 24 padding.
- **Map credit** (built #170): the Mapbox logo and the attribution button stay on, as Mapbox's
  terms require (they may move, never hide). Both sit 8 above the bottom bar's top edge, the
  logo at the bar's left inset (12) and the attribution button at its right inset, clear of
  every control. Nothing else covers them in any state.

Slot styles. One filled capsule at most, per the one-filled-button rule:

| Style | Fill | Text | Used for |
|---|---|---|---|
| Plain | none | `ink` | `Undo`, `Redraw`, a toggle that is off |
| On | `primaryTint` | `primary` | a toggle that is on (same as the active tab) |
| Primary | `primary` | white | `Done` when the ring can close, `Save lawn` |
| Disabled | none | `textMuted` | `Undo` with no points, `Done` under 3 points |

The toggles lose their `: ON` / `: OFF` suffix. The label never changes; the capsule and the
status pill say which mode is live. Accessibility: `accessibilityRole="switch"` with
`accessibilityState={{ checked }}` on the two toggles.

States:

| State | When | Status pill | Bar, left to right |
|---|---|---|---|
| Loading (edit) | zone being read | none; black ground, white `ActivityIndicator`, Cancel pill shown | none |
| Framing | create, 0 points, Draw off | `Pan to frame your lawn` (bold part only) | `Draw` (plain), `Undo` (disabled), `Done` (disabled) |
| Ready to draw | create, 0 points, Draw on (the entry state) | `Tap to place points` (bold part only) | `Draw` (on), `Undo` (disabled), `Done` (disabled) |
| Drawing | 1 or more points, ring open, Draw on | `3 points`, then `Tap to place` | `Draw` (on), `Undo` (plain), `Done` (disabled under 3 points, primary from 3) |
| Drawing, paused | ring open, Draw off | `3 points`, then `Pan to frame` | `Draw` (plain), `Undo` (plain), `Done` (as above) |
| Closed | ring closed, Edit points off | `6,200 sq ft`, then `6 points` | `Edit points` (plain), `Redraw` (plain), `Save lawn` (primary) |
| Closed, editing | ring closed, Edit points on | `6,200 sq ft`, then `Drag a point` | `Edit points` (on), `Redraw` (plain), `Save lawn` (primary) |
| Saving | save in flight | as Closed | `Save lawn` reads `Saving...`; all three slots disabled, bar at 60 percent opacity |

Inside the status pill the two parts are separated by space, not by a character. The area
updates live while a point is dragged. `1 point` is singular.

Address search (create mode only, shown only while there are 0 points; it comes back if `Undo`
removes the last one). A `mapChrome` field 48 tall, radius pill, 12 from each side, 8 under the
top row, `shadows.tabBar`, no border. Placeholder `Search an address to find your lawn`, 15,
`textMuted`. The spinner sits at the right inside the field while searching. Results: a
`mapChrome` card 8 under the field, radius 12, rows 48 tall with 16 padding, 15 `ink`, two
lines at most, divided by `hairlineOnSurface`, no rule under the last row. Not found: a
`mapChrome` card in the same place, 13 `ink`, centered: `Could not find that address. Pan the
map to find your lawn.` A network failure reads the same; the user's next move is the same.

Too many points (more than 40, ring open): a `mapChrome` card in the search slot (the search
field is gone by then, so they never overlap, which they can today), 13 `ink`, centered: `That
is a lot of points. Most lawns need fewer.` It never blocks drawing.

On the map: the ring is a 3 px white line (`mapChrome`) while open and when closed (it is
`primary` today, which disappears into turf); the closed fill is `primary` at 45 percent (35
today). Handles are white circles with a 3 px `primary` edge. While the ring is open the first
handle is the close target: `primary` fill, 3 px white edge. Keep today's handle sizes (18,
and 22 for the first) and touch targets (10 padding, 12 hitSlop); the frames draw the handles
smaller than a thumb needs, and the code is right.

Mid-edge handles (D-137, App track item 30). In Closed, editing, each edge has a handle at its
middle: a 12 white (`mapChrome`) circle with a 2 px `primary` edge at 80 percent opacity, touch
target 36 (8 padding, 4 hitSlop), drawn under the vertices. Dragging one adds the edge's middle
as a point on the first movement and moves it; a tap adds nothing (Undo is off on a closed
ring). Every handle hides during any drag. VoiceOver: `Add a point between points 2 and 3`;
activating adds it. The status pill keeps `Drag a point`: it covers both kinds of handle, and
naming the dots would add a second line for a gesture people find by touch.

Alerts, wording unchanged except where noted:

- Cancel with points placed: `Discard this lawn?` / `Your drawing will not be saved.` /
  `Keep editing` / `Discard`. Cancel with no points leaves at once.
- Save failure: Alert, screen left as it was, bar re-enabled.
- `Remove` leaves this screen. Deleting a zone lives on its Lawn card (`Delete`), one place,
  with the existing confirm. The top right belongs to the status pill.
- Edit mode when the zone cannot be read or no longer exists: Alert `This zone is no longer on
  your lawn.` / `OK`, then go back. Today the screen opens empty in edit mode with no way to
  tell why.

Copy fixes this screen needs (ASCII rule): the middle dots in the status line, the em dash in
the too-many-points line, and the ellipsis character in `Saving...` all go.

### Garage (59:419)

Header/Title `Garage`. Screen padding 16, 10 between a card and the next group's eyebrow.

Populated: one group per type that has a piece, in the fixed order Mower, Trimmer, Edger,
Blower. Each group is an Eyebrow (`MOWER`, plural never: the eyebrow names the type, not a
count) over one Card per piece. Card: name 17 semibold `ink` (the nickname, else `Brand
Model`); under it `Brand Model` 14 `textSecondary`, only when a nickname is set; then outline
Pills 8 below: power source always, drive type when set. A drawn chevron sits at the right,
centered on the card's height, in `textMuted`. The whole card opens the form. The type line
that sits inside each card today goes; the eyebrow already says it. After the last group, 16
below: `Add equipment` (primary, full width). It moves from the top of the screen to the
bottom, where Lawn puts `Add zone`.

| State | What shows |
|---|---|
| Loading | the ground, nothing else (no flash of the empty state) |
| Empty | centered in the screen: `No equipment yet` 18 semibold; `Add your mower, trimmer, and other tools to build your garage.` 15 `textSecondary`, centered, max width 280; `Add equipment` (primary, full width) 24 below |
| Error | ErrorState with retry |

### Equipment form (60:436)

Header/Title `Add equipment` or `Edit equipment`. One Card, padding 20, fields 20 apart, each
a label (14 medium `textSecondary`, sentence case, not an Eyebrow) 8 over its control:

1. `Type`: Segmented, 4 options (Mower, Trimmer, Edger, Blower).
2. `Brand`: text field, placeholder `e.g. Toro`; 8 below it the brand chips, wrapping, the
   shared Chip (selected is `primary` fill, white text). Tapping a chip fills the field;
   typing something else clears the chip. The chip list follows the type (mower brands for a
   mower, handheld brands otherwise).
3. `Model (optional)`: text field, placeholder `e.g. Recycler 22`.
4. `Nickname (optional)`: text field, placeholder `e.g. Old Reliable`.
5. `Power source`: Segmented, 4 options (Gas, Battery, Corded, Manual).
6. `Drive type (optional)`: Segmented, 4 options. Mowers only; the row is removed, not
   disabled, for other types, and a chosen drive type is dropped when the type changes away
   from Mower. Two rules the frame implies but the code does not have yet. The segment label
   is `Self-prop.` (four segments in a 315 wide trough are 79 each and `Self-propelled` does
   not fit; today's control wraps to a second line). The Garage pill and the accessibility
   label keep the full `Self-propelled`. And because the field is optional, tapping the
   chosen segment clears it; `Type` and `Power source` cannot be cleared.

Segmented: `background` trough, radius 10, padding 3, height 40; segments are equal width, one
line, never wrapping; the selected segment is `surface`, radius 8, semibold.

Text fields: `background` fill, radius 10, height 47, padding 14, 16 `ink`, placeholder
`textMuted`, no border (the same field as the location sheet).

Under the card, 16 below: `Save equipment` (primary; `Saving...` while busy, every control
disabled). Edit mode adds `Delete equipment` 8 below it (text button in `destructive`).

| State | What shows |
|---|---|
| Loading (edit) | the ground |
| Not found (edit) | centered `This equipment is no longer in your garage.` and the text button `Back to garage` |
| Missing brand or power source on save | Alert `Missing details` / `Add a brand and power source before saving.`, form left open |
| Save failure | Alert `Could not save` / `Please try again.`, form left open |
| Delete | confirm `Delete this equipment?` / `This permanently removes it from your garage.` / `Keep` / `Delete`; failure is an Alert `Could not delete this equipment` |

The keyboard must not cover the field being typed in (`Nickname` is the one at risk): the
scroll view uses `automaticallyAdjustKeyboardInsets`.

### Share card (58:457, with photo 60:553; leaf cleanup 62:516 and 62:582)

1080 x 1080, captured at that size whatever the preview scale. All numbers in this section are
canvas pixels, taken from the frames. The base card stays free. Side padding 80.

Card type scale, local to the card: `shareEyebrow` 28 regular uppercase letterSpacing 2;
`shareHero` 156 bold; `shareHeroUnit` 64 semibold; `shareStatValue` 60 semibold;
`shareStatLabel` 28 regular; `shareMeta` 28 (tools, URL); `shareDate` 32 medium.

**No photo** (58:457). `surface` card. Top to bottom:

1. Top row at 68: the gradient wordmark (mark only, no tagline) 318 wide at the left; the date
   `Nov 28, 2026` in `shareDate` `textSecondary` at the right, centered on the wordmark.
2. LawnArt of the zones this session covered, centered in a 920 x 375 slot at 155. No lawn
   drawn: the slot is removed and everything below moves up by its height plus 30; nothing
   stands in for it.
3. Hero at 560, left aligned: `MOW TIME` in `shareEyebrow` `textSecondary`, then the duration
   in `shareHero` `ink` (`42:18`, `1:02:18`).
4. A 2 px `hairlineOnSurface` rule 30 under the hero.
5. StatRow 30 under the rule, 109 tall: up to 3 equal cells with 1 px vertical rules 90 tall,
   value over label, centered: sq ft (`6,200`), sq ft/min (`147`), temp (`58F`). A cell with
   no data is omitted and the rest share the width. With no cells, the rule goes too.
6. Footer row 30 under the stats (64 above the bottom edge): the tools at the left in
   `shareMeta` `textSecondary`, joined with commas (`Mower, Trimmer, Edger`), one line,
   ellipsis at 600 wide; `getklippa.com` in `shareMeta` semibold `primary` at the right. With
   no tools the URL stays at the right.

**With an After photo** (60:553). The photo fills the card (cover, center crop) under
`photoScrim`. All text is `onPhoto`; stat labels are `onPhotoSecondary`. The date sits alone at
the top right at 76 (the `After photo fills the card` chip in the frame is a note to the
reader, not part of the card). Everything else is one column, 920 wide, pinned 72 above the
bottom edge and laid out in flow, top to bottom: eyebrow and hero; 28; a 2 px rule in `onPhoto`
at 35 percent; 28; the stats as three equal left-aligned cells, no vertical rules; 28; the
footer row, 60 tall, with the white wordmark 269 wide at the left and `getklippa.com` in
`shareMeta` semibold at the right. No LawnArt and no tools line on the photo card: the photo
is the picture, and the tools are on Mow detail.

The footer row is part of the column, never absolutely positioned, and the tools line is gone
from this variant. That is the fix for the bug Kent saw on 2026-12-06 (the wordmark drawn over
the Tools row): the old card centered a 520 wide wordmark at the bottom with `space-between`
and let three stat lines grow into it. The new column is 478 tall at its tallest and cannot
reach the date.

**Leaf cleanup** (D-096, D-100; no photo 62:516, After photo 62:582). Bags are the hero when
bags were logged:

| | Mow | Leaf cleanup with bags | Leaf cleanup, no bags |
|---|---|---|---|
| Eyebrow | `MOW TIME` | `LEAVES BAGGED` | `LEAF CLEANUP TIME` |
| Hero | duration | the count in `shareHero`, then `bags` or `bag` in `shareHeroUnit` on the same baseline, one space apart | duration |
| Stat cells | sq ft, sq ft/min, temp | time, miles, temp | sq ft, miles, temp |
| Footer left (no photo card) | tools | methods (`Blower, Mulching mower`) | methods |

A leaf cleanup card never shows sq ft/min (it has no mowing pace, D-096), and shows sq ft only
as the fallback when no bags were logged, the same rule as the Log card. LawnArt still shows
on the no-photo card, since it is the lawn the work was done on. Miles is distance
walked from the activity source, two decimals (`1.62`), as on Mow detail; the cell is omitted
without it. D-100 says "the hero ring carries bags"; the redesigned card has no ring, so the
hero number is where that decision lands.

**Share sheet** (`ShareCardModal`). The shared Sheet: `surface`, top radius 24, grabber, padding
24. Title `Share mow` or `Share leaf cleanup` in `sheetTitle`. The preview is the card scaled
to fit, inside a `background` panel with 16 padding and radius 12, so a white card reads
against the white sheet without a border. Then `Share` (primary, full width; `Sharing...`
while busy, disabled) and `Close` (text). A capture or share failure is an Alert `Could not
share` / `Please try again.` with the sheet left open; today it fails silently, which the
conventions rule out. Cancelling the iOS share sheet is not a failure and shows nothing.

What goes away with this card: `StatRing` and the efficiency ring (the pace against your best
is the `Best pace yet` pill on Mow saved now), the `Time` / `Temp` / `Tools` lines, the 520
wide centered wordmark, the centered date headline, and the card's private `compact()` (the
card shows full numbers with thousands separators; it has the room).

### Season Recap card (no new frame; it is frame 58:457 with season content)

Specified 2026-12-08 (design track) for App track item 1, approved by Kent 2026-12-01: one
share card for the season from stats the app already derives, a slim slice of Year in Review.
Prove pillar. It is the January card, while turf is dormant.

**The season** is a calendar year in the phone's local time: sessions whose `startedAt` falls
on or after Jan 1 00:00 and before the next Jan 1 00:00. The recap on offer is:

| Today's date (local) | Recap shown | Why |
|---|---|---|
| Dec 1 to Dec 31 | this year (`2026`) | warm-season turf is dormant; the season is effectively done |
| Jan 1 to the last day of Feb | last year (`2026` until Feb 28, 2027) | the dormant months the card is for |
| Mar 1 to Nov 30 | none | the season is live; the card would be a partial count |

The recap exists only when that season has at least one mow. A season of leaf cleanups only
has no recap (there is nothing in the hero). Outside the window or without a mow, no entry
point shows anywhere: no empty state, no teaser.

**Stats**, one pure function `deriveSeasonRecap(sessions, zones, now)` in `src/stats`, which
returns null when there is no recap and otherwise `{ year, mows, hours, sqFtMowed,
longestStreakWeeks, firstMowAt, lastMowAt }`. Build it by filtering the log to the season and
handing it to `deriveStats` (same rules, nothing re-derived): `mows` is `lifetimeMows`,
`hours` is `lifetimeHours` (every session, leaf cleanups included, as on Statistics),
`sqFtMowed` is `lifetimeAreaSqFt` (mows only; null without a lawn), `longestStreakWeeks` is
`longestStreakWeeks` over the season's sessions (the streak's own week rule, so it follows App
track item 6 when local weeks land; a run that started in the previous December counts only
its in-season weeks). `firstMowAt` and `lastMowAt` are the first and last mow, not leaf cleanup.

**The card** is `MowShareCard` fed by a new `buildSeasonRecapModel(recap, zones)` that returns
a `ShareCardModel`. No new layout and no new tokens: it is the no-photo card (58:457) with
these values.

| Model field | Value | Example |
|---|---|---|
| `sheetTitle` | `Share your season` | |
| `dateLabel` (top right) | `{year} SEASON` | `2026 SEASON` |
| `eyebrow` | `MOWS IN {year}` | `MOWS IN 2026` |
| `heroValue`, `heroUnit` | the mow count, then `mows` (`mow` for 1) on the same baseline, as the bags hero | `18` `mows` |
| `stats` (0 to 3 cells, in order) | hours; sq ft mowed; longest streak | see below |
| `footerLabel` (footer left) | first and last mow day, `formatMowDate` without the year, joined by ` - `; one day alone for a single mow | `Mar 14 - Nov 30` |
| `artZones` | every drawn zone (the whole lawn, not one session's coverage) | |
| `backgroundPhotoUri` | always null: the season card has no photo variant | |

Cells:

1. Hours: one decimal, label `hours` (`42.5` `hours`; `1.0` `hours`). Under one hour in total,
   whole minutes, label `minutes` (`48` `minutes`), never `0.8 hours`.
2. Sq ft mowed: `formatThousands`, label `sq ft mowed` (`186,000`). From 1,000,000 up,
   `formatCompact` (`1.2M`), because a seven digit number does not fit a third of 920 px at
   60 px. Omitted without a lawn; the other cells share the width.
3. Longest streak: the week count, label `weeks in a row` (`1` takes `week in a row`). Always
   present when there is a recap (a mow means at least one week).

Strings are ASCII. A season of one 36 minute mow on a 6,200 sq ft lawn reads `1` `mow`, then
`36` `minutes`, `6,200` `sq ft mowed`, `1` `week in a row`, and the footer `Jun 2`.

**Entry points.** Both open `ShareCardModal` with the recap model. No new route and no new
analytics event (the sheet is not a screen, so `$screen` does not change).

- Statistics: while a recap exists, a Card goes first, above `LAST 12 WEEKS`. Eyebrow
  `2026 SEASON`; one line in `statValue` semibold `ink`, `18 mows - 42.5 hours` (the hours
  part follows cell 1's rule: `48 minutes`); 16 below it, Button/Primary full width `Share
  your season`. It is the screen's only filled button; the no-lawn `Draw your lawn` in
  LIFETIME stays Secondary.
- Home: while a recap exists, a ListRow card under the `ALL TIME` row, 16 above it: title `Your
  2026 season`, subtitle `18 mows - 42.5 hours`, the drawn chevron. The whole row opens the
  sheet. Not shown in Home's empty state (no mows means no recap) and not while a mow is in
  progress (the banner owns the bottom of Home then).

**States.**

| State | Statistics | Home |
|---|---|---|
| Recap exists | season card first | season row under `ALL TIME` |
| Mar 1 to Nov 30, or no mow in the season | no card; the screen is as today | no row |
| Log failed to load | the screen's ErrorState; no card | the screen's ErrorState; no row |
| Mow in progress | card shows | no row |
| Capture or share fails | the sheet's Alert `Could not share` / `Please try again.`, sheet stays open (as the mow card) | same |

**Tier.** The guardrail puts celebration in Pro, and this card is celebration. Pro does not
exist yet (no purchase, no entitlement, nothing paywalled anywhere), so the recap ships to
everyone and is listed as a Pro feature for the day Pro is designed. Do not build a gate, a
lock icon, or a `Pro` badge for it now. The base share card stays free either way.

**Tests.** The season window at Nov 30 23:59, Dec 1 00:00, Feb 28 and Feb 29 23:59, and Mar 1
00:00 local; a season with leaf cleanups only returns null; leaf cleanups count toward hours
and the streak but not the hero, sq ft, or the footer dates; `mow` / `mows` and `week` /
`weeks`; the minutes fallback under an hour; the 1,000,000 switch to compact; no lawn drops the
sq ft cell and the art; both entry points absent outside the window and in the ErrorState.

Look at it on a real phone first: the three cells with `186,000` in the middle, and the
`18` / `mows` baseline, on the share sheet preview at a small phone's width.

## Corrections to built screens

Small changes to screens that have shipped, found while bringing this file up to date. They
are queued on the app track as one item.

1. LawnArt name tags: anchor, clamp, and collide rules (Shared components, LawnArt).
2. Mow saved for a leaf cleanup: bags in the middle cell when logged, per D-100 (Mow saved).
3. Mow edit: confirm before a job change that removes height of cut and tools (Mow edit).
4. Statistics with no sessions: omit `Longest 0 weeks` (Statistics).
5. Tab bar: solid `surface` under Reduce Transparency if iOS does not do it (TabBar).

## Build phases for the app track

Each phase is one PR, reviewed cold, flagged in the digest as a risky UI change. Phases 1 to 5 are
JS only.

1. Foundation and Home: tokens, type scale, duration helper, Card, StatRow, Pill, Chip, Button
   variants, headers, the opaque pill TabBar with new icons and bottom padding on every tab
   screen, Mow as a tab, StreakRing, Home in all states, banner restyle, ASCII copy fixes.
2. Record and save: Mow record states, first-mow sheet, Save mow, Mow saved.
3. Log and Mow detail read view, edit form restyle.
4. Statistics with the chart, Profile, location sheet, Lawn with LawnArt.
5. Share card (with the leaf cleanup variants and the share sheet), Garage, equipment form,
   lawn drawing chrome. `StatRing`, the `border` token, and the two private `compact()`
   helpers lose their last consumers here: delete them.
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
- Lawn drawing: the white pills and the white ring line over a pale roof, concrete, or dormant
  Bermuda (the line was green before); the bottom bar against the home indicator; dragging a
  handle near the bottom bar.
- The share card footer on a photo card with four tools and a time over an hour.
- LawnArt name tags on an L-shaped zone and on two small zones side by side.
