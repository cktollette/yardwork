# First-run flow spec

Status: built (#185; spec 2026-12-26), as built: after `Log your last mow` saves, the flow lands
on the Log tab (showing the new mow) instead of Home. For App track item 23 (Track, v1, M). Kent
approved the flow 2026-12-26 for v1, and it must merge before the 2027-01-16 freeze. Part of
the redesign spec (`docs/design/redesign.md`): its tokens, components, and rules apply. No new
tokens. If the pending Home restyle (the "Make Klippa feel like Strava" thread) is approved, these
screens pick up its color and type changes through the shared tokens; nothing here is drawn on
Home. No Figma frame: five plain screens built from Card, ListRow, chips, the Statistics
progress gate, and Buttons. Decision: D-129.

What it is: a new user opens Klippa in late January, when the grass is dormant and there is no
mow to log. Instead of a system alert and empty screens, four quick steps (a goal, the hardiness
zone, the grass type, the lawn trace) end on a result that needs no mow: the lawn's square footage
and its pre-emergent window, with two optional next steps. Every step can be skipped. It attaches
to the mow by setting up everything the first mow, the grass growth card, and the pre-emergent
reminder read.

What it is not: no account, no email, no Pro offer (D-125 is for later), no location-derived
zone (D-069: the zone is chosen, never inferred), no tutorial carousel, no new notification.

## 1. Who sees it

Shown once, on launch, to a new install. All three must hold:

- the log has no sessions (no mow, leaf cleanup, or pre-emergent);
- `@yardwork/first-run` is absent (new key, versioned envelope, additive:
  `{ finishedAt: number, outcome: 'done' | 'skipped' }`);
- the old lawn onboarding flag (`@yardwork/lawn-onboarding-dismissed`) is not set.

So an existing user who has logged anything, or answered the old alert, never sees it. A step
whose answer already exists is left out, and the progress bar counts only the steps shown: the
zone is set (step 2), any zone has a grass type (step 3), the lawn has a zone (step 4). A user who
traced from the Lawn tab before ever logging sees only what is missing, and with nothing missing
goes straight to the result. A failed read of the log, the record, or the flag counts as "do not
show" and dev-logs: never put an existing user through it by mistake. Reinstalling clears local
data, so it shows again.

It replaces the `Welcome to Klippa` Alert on the Mow tab: delete that Alert and its call. Finishing
or skipping the flow also sets the old onboarding flag, so the first mow sheet's gate
(`firstMowGateRef`) keeps working unchanged.

## 2. Shape

A modal stack over the tabs (`FirstRun`), presented before Home renders, full screen, `background`
ground, no tab bar. Every step has the same frame:

- **Top bar** (safe area top + 8, 16 side inset): a back chevron at the left on steps 2 to 4 (none
  on step 1); `Skip` at the right, 15 semibold `textSecondary`, 44 pt hit area. `Skip` skips this
  step only and moves on.
- **Progress**: the Statistics progress gate (4 segments, 6 tall, `track` and `primary`) under the
  top bar, 16 below, full width minus 32. The segment for the current step and every earlier one
  is filled.
- **Title**: 24 below the progress, `largeTitle` 30 bold `ink`, left aligned, 16 side inset. Under
  it, 8 below, one line of 17 `textSecondary`.
- **Body** below, then the step's buttons pinned 16 above the safe area bottom.

Swipe-down to dismiss is off (the stack is modal and full screen). The only ways out are the
steps, `Skip`, and the result's buttons.

## 3. The steps

### Step 1. Goal

- Title `What do you want from your lawn?` Subtitle `Pick one. You can change your mind later.`
- Body: one Card holding four ListRows, `hairlineOnSurface` between them, no chevrons. Tapping a
  row selects it (a `primary` check glyph at the right, 22) and moves to step 2 after 200 ms so
  the check is seen. No Continue button on this step.
  1. `Mow on a steady schedule` / `Know when the next cut is due`
  2. `Get ahead of weeds` / `Put pre-emergent down on time`
  3. `See my numbers` / `Time, square feet, streaks`
  4. `Keep the lawn healthy` / `Mow at the right height`
- Stored on the device in the first-run record as `goal` (`schedule`, `weeds`, `numbers`,
  `healthy`), and it orders the result (section 4). Skip: no goal.

### Step 2. Hardiness zone

- Title `What's your hardiness zone?` Subtitle `It sets your pre-emergent window. Most of North
  Texas is 8a or 8b.`
- Body: the zone chips from the Profile location sheet (`1a` to `13b`, the same list in
  `src/profile/location.ts`), here wrapped in a grid (not one sideways line), 8 apart, outline
  pills; the chosen one is filled (`primary`, white text). Under the grid, 16 below, a text link
  `Find your zone` (15 semibold `primary`) that opens `https://planthardiness.ars.usda.gov/` in
  the browser.
- Buttons: `Continue` (primary, full width), disabled until a zone is chosen. `Continue` saves
  `hardinessZone` on the property through the property repository (the same field the Profile
  sheet writes) and moves on. Skip: nothing saved.

### Step 3. Grass type

- Title `What grass do you have?` Subtitle `It tunes when Klippa says your next mow is due.`
- Body: the `GRASS_TYPES` chips (`Bermuda` to `Other`), wrapped, 8 apart, outline; chosen is
  filled. Under them, 16 below, `Not sure? Skip this. You can set it per zone on the Lawn tab.` in
  15 `textSecondary`.
- Buttons: `Continue` (primary), disabled until a type is chosen. The type is held in the flow
  (there is no zone to put it on yet) and written in step 4. Skip: none.

### Step 4. Trace the lawn

- Title `Trace your lawn` Subtitle `Tap the corners on the satellite map. Takes about a minute.`
- Body: one Card with the LawnArt placeholder (the dashed `placeholderStroke` outline from the
  empty Lawn hero, 120 tall, centered), then 16 below, two lines in 15 `textSecondary`: `Your
  square footage shows on every mow.` and `The outline stays on your phone.`
- Buttons: `Trace my lawn` (primary) opens `LawnDraw` in `create` mode over the flow. When it
  returns with at least one zone saved, the grass type from step 3 (if any) is written to every
  new zone that has none, `lawn_traced` is sent (section 6), and the flow moves to the result.
  When it returns with no zone (the user backed out), the step stays, unchanged.
- Skip: to the result. If a grass type was chosen and no lawn was traced, it is kept in the
  first-run record as `pendingGrassType` and written to the first zone the user saves later (in the
  property repository's zone create path), then cleared. Nothing the user tapped is lost.

## 4. The result

No progress bar, no `Skip`, no back chevron. Top to bottom:

1. Title `Your lawn is set up` (`largeTitle`), or `You're set up` when no lawn was traced.
2. Two cards, 16 apart. With goal `weeds`, the window card comes first; otherwise the lawn card.
   - **Lawn card**: eyebrow `YOUR LAWN`; the total in `heroValue` 40 bold `ink` (`6,200`) with
     `sq ft` in 17 `textSecondary` on the same baseline; under it, 8 below, `2 zones - Bermuda` in
     15 `textSecondary` (zones count; ` - ` and the grass type when set). No lawn: `--` in
     `textMuted` and a `primary` text link `Trace your lawn` that reopens `LawnDraw` and, on
     return with a zone, redraws this screen.
   - **Window card**: eyebrow `PRE-EMERGENT WINDOW`; `Mar 1 to Mar 25` in `statValue` 22 semibold
     `ink` (this year's window when its close date has not passed, otherwise next year's, from
     `preEmergentWindow`); 8 below, `Zone 8a - put it down before soil reaches 55F and crabgrass
     sprouts.` in 15 `textSecondary`; 12 below, a text button `Remind me when it opens` (15
     semibold `primary`) when notification permission is `undetermined` and not asked this year.
     It asks once through the existing reminder ask (records the year in the same asked store),
     and on `granted` becomes `Reminder set for Mar 1` in 15 `textSecondary`. Already `granted`:
     that line from the start. `denied`: no line.
     - Zone 11 and up: `No pre-emergent window in Zone 11a` in `statValue`, no reminder line.
     - No zone: `Set your zone to see it` in `statValue` `textMuted` and a `primary` text link
       `Choose zone` that returns to step 2 (then straight back here on `Continue`).
3. Buttons pinned at the bottom: `Log your last mow` (Button/Secondary, full width) opens Save
   mow in its past-session variant (the `Log a past mow` form) over the flow; on save the flow
   finishes and Home shows that mow. Under it, 8 below, `Go to Klippa` (primary, full width)
   finishes the flow and lands on Home. One filled button on the screen.

Finishing writes `{ finishedAt, outcome: 'done' }`. Skipping every step still reaches the result;
`outcome` is `skipped` only when all four steps were skipped.

## 5. States

| State | What happens |
|---|---|
| New install, all gates pass | flow on launch, before Home |
| Any gate fails or a read fails | no flow; Home as today |
| App killed mid-flow | the record is absent, so the flow opens again on next launch with only the steps whose answers are still missing (section 1); what was saved stays |
| Zone save fails | Alert `Could not save your zone` / `Please try again.`, step stays |
| First-run record write fails | dev-log; the flow still closes. Next launch the gates (a lawn or a mow now exists in most cases, or the old flag is set) keep it from showing again |
| Lawn drawing fails or is cancelled | back on step 4, unchanged |
| Past mow save fails | Save mow's own Alert, form left open (as today) |

## 6. Analytics

Categories only, respecting the usage data switch (on by default, as every event):

- `lawn_traced` `{ from: 'first_run' | 'lawn_tab' }`: sent when a lawn with at least one zone is
  saved from `create` mode. No size, no zone count, no location (Kent's rule).
- `first_run_finished` `{ goal: 'schedule' | 'weeds' | 'numbers' | 'healthy' | 'none', zone_set:
  boolean, grass_set: boolean, traced: boolean, logged_past_mow: boolean }`, once, when the flow
  closes. The zone and grass values themselves are not sent.

Both fit the policy's "an event can carry counts and categories"; no site change.

## 7. Free and Pro

All free. No offer, no badge (D-125 places the one Pro offer after the first result once Pro
exists; this spec leaves room for it under the result's buttons and draws nothing there now).

## 8. Build split

One PR (M): the gate and record, the `FirstRun` stack with four steps and the result, removal of
the welcome Alert, the pending grass type hook in the zone create path, `lawn_traced` and
`first_run_finished`.

Tests: the gate (each of the three conditions alone blocks it; a read failure blocks it); steps with an existing answer are left out and the progress bar counts the rest; every
step's Skip moves on without saving; step 1 advances on tap; Continue is disabled until a choice;
the zone saves through the repository; the grass type lands on every new zone from the trace and,
when the trace is skipped, on the first zone saved later, then clears; the result orders cards by
goal, shows this year's or next year's window, zone 11 and no zone; the reminder line by
permission; `Log your last mow` finishes the flow on save; the record and the old flag are written
on finish; the welcome Alert is gone; `lawn_traced` from both entry points with no size or
location; `first_run_finished` once with the right booleans and not when the usage switch is off.

Look at it on a real phone first: the zone grid at a small phone's width, the 200 ms step 1
advance, and the hand-off into and back from lawn drawing.
