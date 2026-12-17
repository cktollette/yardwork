# Smart checklists spec

Status: built (#158, #159; spec 2026-12-16, as-built notes 2026-12-17), for App track item 12, backlog row "Smart
checklists (recurring + conditional)" (Guide, v1, M). Part of the redesign spec: its tokens,
components, and rules apply unchanged. No new tokens. No Figma frame: it is rows added to the
Before you mow card (`redesign.md`, Mow (record), D-113).

What it is: up to three short items on the Before you mow card, at the moment the mower starts,
picked by rules from data already on the phone. Two kinds: recurring upkeep (blade, oil) and
conditional advice for this cut (long gap, heat, wet grass). Items can be checked off; checked
items are stored on the mow.

What it is not: a to-do app. No free-text items, no user-made rules, no reminders or
notifications of its own, no due dates, nothing on Home. No fertilizer items: the app does not
log fertilizer, and the guardrails rule out being a fertilizer store, so a fertilizer rule would
advise on something the user cannot record here. The backlog row's "rain in 48 hours
suppresses fertilizer" example is dropped for that reason (D-117).

## 1. Where

Only on the Before you mow card, under the photo and height of cut row, while the card shows
(Mowing and Paused, until `Skip` or `Finish`). Not on Mow saved: after the cut is too late for
every item. Not on Home: Home already carries one recommendation (grass growth), and a list
there would read as a to-do app.

Layout: a 1 px `hairlineOnSurface` rule 16 under the photo row, then one row per item. A row
is 44 tall minimum: a 22 pt round check on the left (1.5 px `outline` ring; checked is a
`primary` fill with a white tick), 12, then the title (15 medium `ink`) over the reason (13
`textSecondary`, up to two lines). The whole row toggles. Checked: the title stays `ink`,
nothing is struck through (a check means done, not dismissed).

At most 3 rows; on a phone shorter than 700 pt, at most 2 (the card already competes with the
88 pt clock and the 112 pt control there). Rows past the cap are not shown and not counted.

No rules fire: no rule, no hairline, no section, no empty text. The card is exactly the D-113
card. That is the empty state.

`accessibilityRole` `checkbox` per row, with `accessibilityState.checked`, label = title.

## 2. The rules, in priority order

Data: the grass growth model and its cached daily fetch (`docs/design/grass-growth.md`), the
log, the Garage, and the value in the card's height of cut stepper. The daily Open-Meteo
request adds `precipitation_sum` (inches) to the days it already returns: same request, same
coordinate, same cache key with its envelope bumped to v2 (additive; a v1 cache simply has no
rain and the rain rule stays off until the next fetch).

| # | Id | Fires when | Title | Reason | Checking it |
|---|---|---|---|---|---|
| 1 | `raise_deck` | grass growth has a usual, and growing days since the last mow are at least 1.5 times the usual | with a height of cut set: `Raise to 3.5" for this cut` (the current value plus 0.5, at most 4.5); without: `Raise the deck a notch for this cut` | `It has grown a lot since Dec 5. Cutting more than a third stresses the grass.` | sets the card's height of cut to the raised value (when one is set); unchecking puts it back |
| 2 | `heat_hoc` | the lawn class is cool, today's forecast high is at least 90F, and the height of cut is set below 3.5 | `Mow at 3.5" in this heat` | `Fescue holds up to heat better when it is left tall.` (the largest classed zone's grass type) | sets the height of cut to 3.5; unchecking puts it back |
| 3 | `wet_grass` | rain yesterday plus today so far is at least 0.25 in | `Expect wet clippings` | `0.6 in of rain since yesterday. Bag or side-discharge, and watch for ruts.` | nothing else |
| 4 | `sharpen_blade` | at least 20 hours of mowing since the last mow where this item was checked (or since the first mow) | `Sharpen the mower blade` | `21 hours of mowing since the last sharpening.` (`since you started logging` when never checked) | resets its count when the mow is saved |
| 5 | `change_oil` | the Garage has a mower with `powerSource` gas, and at least 50 hours of mowing since this item was last checked (or since the first mow) | `Change the mower oil` | `52 hours of mowing since the last change.` | resets its count when the mow is saved |

Rules 1 and 2 never show together: if both fire, only `raise_deck` shows (it already raises the
deck). Hours of mowing count sessions whose job is a mow (not leaf cleanup, not pre-emergent),
the current mow excluded. Thresholds are the usual small-engine guidance (sharpen about every
20 to 25 hours; change oil about every 50 hours or once a season), kept as named constants.

A rule whose data is missing does not fire and says nothing: no grass type or no usual (rule 1),
no class or no forecast (rule 2), no rain in the cache (rule 3), no mows (rules 4 and 5), no
gas mower (rule 5). No error text anywhere: a failed or stale fetch means the weather rules are
quiet for this mow.

The list is computed once when the card first shows for this mow and kept with the timer
state, so items do not appear or vanish mid-mow (except that rule 2 drops if the user raises
the height of cut to 3.5 or more by hand, and rule 1 never drops once shown).

As built (D-118), where the rules above were silent:

- The timer keeps each shown item's words, and the height it sets, so the copy never changes
  mid-mow or after a relaunch.
- Rule 1 stays quiet when the height of cut is already 4.5 (it has nowhere to go).
- Checking rule 1 or 2 never lowers a taller height the user set by hand; unchecking restores
  the height from before the check.
- The recurring counts (rules 4 and 5) include the mow the item was checked on, so the count
  restarts after that mow, not before it.
- Rules 2 and 3 read the grass growth cache only when it was fetched today. The Mow tab never
  fetches weather; if Home has not fetched today, both rules are quiet for this mow.
- Rule 3 needs both days' amounts. Today's amount is Open-Meteo's daily total for today,
  forecast hours included, so a wet forecast counts before the rain falls.
- The log is read fresh when a mow starts (#159), so a mow saved a moment ago counts.

## 3. What is stored

- Timer state (envelope v3 to v4, additive): `checklist?: { id, checked }[]`, the shown items
  and their check state, so a relaunch shows the same list.
- The mow record (schema bump, additive): `checks?: ChecklistId[]`, the ids that were checked
  at save. Absent when none. Tolerant read: unknown ids are dropped and dev-logged.
- Unchecked items are not stored. A skipped card stores nothing.
- Recurring counts are derived from `checks` on past mows, never stored on their own.

Save mow does not show the list (the card is the one place), but it carries `checks` through.
Mow detail adds a `Done` row in the Details card, after `Tools`, listing the checked items as
outline pills: `Sharpened blade`, `Changed oil`, `Raised deck`, `Mowed tall for heat`,
`Wet clippings` (past-tense labels, one per id). Row omitted when none. Mow edit does not edit
`checks`.

## 4. Free and Pro

Recurring upkeep (rules 4 and 5) is a count from the log: free. Conditional advice (rules 1 to
3) is interpretation: Pro. Pro does not exist yet, so everything ships to everyone with no gate
(D-103). When Pro is designed, a free user sees only rules 4 and 5.

## 5. Privacy

The Open-Meteo request gains daily rainfall. Same PR as the build that first sends it, change
`site/privacy.html` (Weather, second paragraph) from `the daily high and low temperatures at
your lawn` to `the daily high and low temperatures and rainfall at your lawn`, and in
`site/trust.html` the Open-Meteo item from `daily high and low temperatures for your lawn` to
`daily high and low temperatures and rainfall for your lawn`. Nothing else changes: same
coordinate, same rounding, nothing about the user. Bump the policy's effective date.
Analytics: none new; never send checklist ids.

## 6. Build split

One PR is fine (M): the pure rules module (`src/checklist/`), the rain field in the daily
service and cache v2, the rows on the card, timer state v4, the mow field and the Mow detail row,
the site lines above.

Tests: each rule fires and stays quiet at its threshold edges; 1 suppresses 2; the cap of 3 and
of 2 on a short phone; priority order; checking 1 or 2 sets the height of cut and unchecking
restores it; recurring counts reset from a past mow's `checks` and ignore leaf cleanups and
pre-emergents; missing data keeps each rule quiet; the list survives a relaunch; `checks` saved
only for checked items; v1 cache without rain; timer envelope chain to v4.

Look at it on a real phone first: the card with two items on a small phone above the `Pause`
circle and the tab bar.
