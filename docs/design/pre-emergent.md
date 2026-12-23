# Pre-emergent application + Season Opener spec

Status: built 2026-12-10 in three PRs (#132 job, #133 opener, #134 reminder); this file is
updated to what shipped (design track, 2026-12-11; D-119, #164, folded in 2026-12-22). Specified by the design track, 2026-12-08, for App track item 4, approved by Kent
2026-12-03. Hard date: in TestFlight by mid-February. Part of the redesign spec
(`docs/design/redesign.md`): its tokens, components, and rules apply here unchanged, and where
this file names a screen section there, it amends that section. No new tokens. No new Figma
frames: every screen below is an existing frame with different rows or copy.

Pillars: the job type is Track; the reminder, the celebration and the card are Prove.

What it is, in one line: a third job, `Pre-emergent`, beside `Mow` and `Leaf cleanup`; the
first one dated January to June opens that year's season (D-119); one local notification says when the
user's window opens.

What it is not: no product list or store, no soil temperature (the weather endpoint has none,
so nothing here promises one), no points, no leaderboard, no badge, no push server.

## 1. The job (Track)

### Model (additive, schema bump, nothing rewritten)

- `job` gains `'pre_emergent'`. `sessionJob` reads it exactly like `'leaf_cleanup'`: only the
  exact stored string counts; anything else reads as a mow. Add `isMowJob(record)` and move
  every "is this a mow" check that today says `!isLeafCleanup` onto it, so a pre-emergent is
  never counted as a mow by accident. Audit list: `deriveStats`, `weeklyChart`, the Log month
  counts, Home's last-session card, Mow saved, the share card model, the recap, best pace.
- New optional field `preEmergent?: { product?: string; rate?: { value: number; unit:
  PreEmergentRateUnit }; wateredIn?: boolean }`, written only on a pre-emergent.
  - `product`: free text, trimmed, 1 to 60 characters, ASCII not enforced (it is the user's
    label, shown as typed). Empty means absent.
  - `rate.value`: a positive decimal, up to 3 decimal places, at most 99. `rate.unit` is one
    of `lb_per_k` (`lb / 1,000 sq ft`), `oz_per_k` (`oz / 1,000 sq ft`), `floz_per_k` (`fl oz
    / 1,000 sq ft`). A value without a unit is not saved (the form defaults the unit, below).
  - `wateredIn`: true, false, or absent (not answered). Never default it.
  - Tolerant reads: a malformed `preEmergent` (wrong types, a rate without a known unit, a
    blank product) drops that part and dev-logs; the session still loads.
- What a pre-emergent counts toward, the leaf cleanup rule (D-096): the week streak, hours,
  distance, the 12 week chart. Not a mow: out of the mow count, cadence averages, area mowed,
  pace, best pace, average HOC, most-used tool, and the Season Recap hero and dates.
- Analytics: `mow_saved` already sends `job`; it will send `pre_emergent`. Never send the
  product, the rate, or `wateredIn` (no new properties, so the privacy policy and the App
  Privacy label are unchanged).

### Save mow (amends redesign "Save mow")

Job chips become three, in this order: `Mow`, `Leaf cleanup`, `Pre-emergent`. They fit on one
line at 393 pt (about 300 pt of chips); on a narrow phone they wrap, which is fine.

| Row | Mow | Leaf cleanup | Pre-emergent |
|---|---|---|---|
| Height of cut | shown | not shown | not shown |
| Bags | `Clippings bags` | `Leaf bags` | not shown |
| Tools | `Tools` chips | `Method` chips | not shown |
| Product | | | `Product`, text field, placeholder `Name on the bag` |
| Rate | | | `Rate`, decimal field (placeholder `0.0`) and three unit chips under it: `lb`, `oz`, `fl oz`, with the caption `per 1,000 sq ft` beside them. `lb` is chosen by default |
| Watered in | | | `Watered in`, Segmented `Yes` / `No`, nothing chosen at first; tapping the chosen segment clears it |
| Zones covered | 2+ zones | 2+ zones | 2+ zones |
| Notes label | `Mow notes` | `Leaf cleanup notes` | `Pre-emergent notes` |
| Button | `Save mow` | `Save leaf cleanup` | `Save pre-emergent` |
| Save failure | `Could not save mow` | `Could not save leaf cleanup` | `Could not save pre-emergent` |

Rows sit in the optional details card in this order: Product, Rate, Watered in, Zones covered,
Notes. All three are optional; a pre-emergent with none of them saves. The decimal field takes
`0.37` or `.37`; anything that does not parse to a positive number at most 99 shows the
inline line `Enter a rate like 0.37` under the field and blocks Save until fixed or cleared.
The switch-back rule holds: switching job keeps what was typed until save.

### Mow edit (amends redesign "Mow edit")

The same rows as Save mow. A job change that would drop stored fields confirms first (the
Corrections item 3 alert, extended): leaving pre-emergent drops product, rate, watered in.
Alert title `Change job?`, body `This drops the product, rate, and watered in from this
session.`, buttons `Change` and `Cancel`. The reverse direction confirms too, as built: changing
a mow that has a height of cut, tools, or a bag count to a pre-emergent asks `Change to
pre-emergent?` before those go (the same pattern as `Change to leaf cleanup?`).

### Mow saved (amends redesign "Mow saved")

A pre-emergent that is not the season opener: title `Pre-emergent saved`, button `Share
pre-emergent`, no best-pace pill, StatRow time, sq ft, miles (cells omitted without data). The
streak ring and copy follow the existing rules. The season opener variant is in section 2.

### Mow detail (amends redesign "Mow detail")

Eyebrow `PRE-EMERGENT TIME`. First StatRow: sq ft only. Second StatRow: steps, miles. Details
card rows, in order: `Season` `2027 season opener` (only on the opener), `Product`, `Rate`
(`0.37 oz / 1,000 sq ft`), `Watered in` (`Yes` or `No`; row dropped when not answered),
`Weather`, `Zones`, `Notes`. Button `Share pre-emergent`. Header title is the date.

### Log (amends redesign "Log")

Card: `PRE-EMERGENT` on the right of the day (as `LEAF CLEANUP`); stats time, sq ft, miles;
pills: product, rate (`0.37 oz / 1,000 sq ft`), `Watered in` (only when true). The opener's
card adds a first pill `Season opener` in the `primary` edge style (the Home status pill
style: it is good news). Month heading counts it on its own after leaf cleanups:
`3 mows - 1 leaf cleanup - 1 pre-emergent` (`2 pre-emergents`).

### Home (amends redesign "Home")

Last-session card: eyebrow `LAST PRE-EMERGENT` when the newest session is one. Status pills and
the button follow the existing streak rules, with one copy swap as built: when the only
session this week is a pre-emergent, the good-state pill reads `Pre-emergent down this week`
(the leaf cleanup pattern, `Leaves cleared this week`). `Share last mow` on Home opens the
opener's `Share season open` card when the newest session is the opener.

## 2. Season Opener (Prove)

### What opens a season

The season is the calendar year in local time, the same season as the Season Recap (D-103).
The season opener is derived, never stored: the earliest session by `startedAt` in that year
whose job is `pre_emergent` and whose local month is January to June (D-119), not counting
one dated after now. A pre-emergent dated July to December (a fall Poa annua pass) is an
ordinary pre-emergent: no `SEASON WEEK` on Mow saved, no `Season` row or `Season opener` pill,
no SEASON OPEN share card, and it never restarts the streak. Editing or deleting sessions moves it (delete the opener and the
next pre-emergent that year becomes it). Only the current year's opener gets the celebration;
an old-dated pre-emergent saved for a past year is an ordinary pre-emergent.

### The streak restarts from the opener (Kent's ask)

`currentStreakWeeks` counts only weeks from the week of the current year's opener onward. So
the opener's own week is week 1, whatever ran over winter. `longestStreakWeeks` is untouched
(history keeps the winter run). Before any opener exists in the year, the streak is counted as
today. Put the cut in `deriveStats` as an option (`seasonOpenAt`), computed once by the
caller, so the chart, Home, Profile, Statistics, and Mow saved all agree. It uses the
streak's own week rule, local weeks (D-109) and the dormant rule (D-110), both built
2026-12-11: the dormant rule keeps a streak alive through winter, and the opener is where
that winter streak ends and the season starts. The Season Recap opts out of the cut: its
`longestStreakWeeks` and streak read the whole season.

Answered by Kent 2026-12-22 (D-119): only a pre-emergent dated January to June can open the
season. The fall question is closed; shipped in #164.

Say it once in the digest when it ships: a user with a winter streak sees it go to 1 on the
day they log their first pre-emergent. That is the point (a fresh season), and the Mow saved
copy below says so.

### Mow saved, opener variant

Replaces the pre-emergent variant when the saved session is the current year's opener.
Centered, top to bottom: StreakRing 156, full gradient, `1`; eyebrow `SEASON WEEK`; title
`2027 season open` (`celebrationTitle` 32 bold); one line `Your streak starts fresh today.`
(`textSecondary`); the StatRow card (time, sq ft, miles); `Share season open` (primary);
`Done` (text). No best-pace pill.

If the opener was saved with an earlier date in a past week (a late log), the ring shows the
real current streak from that week, and the line reads `Season open since Mar 9.`

### The share card

`MowShareCard`, fed by the share card model with a pre-emergent branch. No new layout.

| Field | Opener | Other pre-emergent, lawn drawn | Other pre-emergent, no lawn |
|---|---|---|---|
| `sheetTitle` | `Share season open` | `Share pre-emergent` | `Share pre-emergent` |
| `eyebrow` | `SEASON OPEN` | `PRE-EMERGENT` | `PRE-EMERGENT TIME` |
| hero | the year, `2027`, no unit | sq ft covered, unit `sq ft` | duration |
| cells | sq ft, time, temp | time, temp | temp |
| footer left (no-photo card) | product and rate joined by ` - ` (`Prodiamine - 0.37 oz / 1,000 sq ft`), ellipsis at 600 | same | same |
| date, art, photo | as the mow card | as the mow card | as the mow card |

A cell without data is omitted. Without a product or rate the footer left is empty. The
photo variant follows the mow card's photo rules (no footer-left line there).

## 3. The reminder (Prove)

### The window

A pre-emergent window by USDA hardiness zone, from the Profile location sheet's saved zone.
Dates are when the window opens and when it closes, for the `a` half of the zone; the `b`
half opens and closes 7 days earlier (it is warmer).

| Zone | Opens | Closes |
|---|---|---|
| 3 and colder | May 15 | Jun 5 |
| 4 | May 1 | May 25 |
| 5 | Apr 15 | May 10 |
| 6 | Apr 1 | Apr 25 |
| 7 | Mar 15 | Apr 10 |
| 8 | Mar 1 | Mar 25 |
| 9 | Feb 15 | Mar 10 |
| 10 | Feb 1 | Feb 25 |
| 11 and warmer | no window | |

Basis: crabgrass germinates once soil holds about 55F at 4 inches, and the product must be
down and watered in before that (MSU, UNL, NC State below). The table puts the open date
about a week ahead of the typical date for that zone. Check against the one point we know:
DFW is 8a and its window is about Mar 8 to 15 (App track item 4 sources); the reminder fires
Mar 1, a week ahead. Grass type does not move the date: crabgrass sprouts on soil
temperature whatever turf it is in. It is a calendar estimate and the copy says so.

Zones 11 and up get no reminder, and nothing in the UI offers one. A missing zone means no
reminder until the user sets one.

### The notification

One local notification a year, at 9:00 AM local on the open date. Nothing leaves the phone:
`expo-notifications` local scheduling only. Never request a push token.

- Title: `Pre-emergent window is open`
- Body: `Zone 8a soil usually nears 55F in the next few weeks. Get it down before crabgrass
  sprouts.` (the zone as saved)
- Tap: opens Home, and never pops a form the user has open.

Rescheduled on every Home load and after a zone save, which covers zone and permission
changes. The push entitlement that the config plugin adds is stripped (D-108); the build carries
HealthKit only. Cancelled once the current
year's opener exists. Not scheduled for a date already past this year (it goes to next year).
If the user already logged a pre-emergent before the open date, nothing fires.

### Asking for permission (Home season row)

The Season Recap added one row under `ALL TIME` on Home. That slot becomes the season row,
which shows at most one thing, chosen top-down:

| When (local) | Condition | Row title | Subtitle | Tap |
|---|---|---|---|---|
| Any time | a mow is in progress, or Home is empty or in error | no row | | |
| Jan 1 to the open date | zone set, has a window, not asked yet | `Pre-emergent reminder` | `Get a heads-up when Zone 8a's window opens` | iOS permission prompt, then schedule |
| Jan 1 to the open date | zone set, has a window, reminder scheduled | `Pre-emergent reminder set` | `Mar 1 - Zone 8a` | opens the location sheet (to change the zone) |
| Jan 1 to the open date | no zone saved | `Pre-emergent reminder` | `Set your hardiness zone to get one` | opens the location sheet |
| Open date to close date + 14 days | no opener this year, zone has a window | `Pre-emergent window is open` | `Zone 8a - Mar 1 to Mar 25` | switches to the Mow tab |
| Dec 1 to end of Feb | none of the above, a recap exists | the Season Recap row | | the recap sheet |
| otherwise | | no row | | |

"Asked" means the user answered the iOS prompt either way, or permission was already denied.
If iOS says denied, the row is not shown again until next January, and the row never links to
Settings (one ask a year, no nagging). Asking happens only from the tap, never on launch.
Statistics keeps its season card for the recap; the reminder is Home only.

### Device-only checks (flag in the digest)

The iOS permission prompt and that the notification fires at 9:00 AM local (use a test zone
whose open date is tomorrow on a dev build, or move the phone's date). `expo-notifications`
is a native dependency and its config plugin adds a push entitlement: ride the next native
build, never a last-minute one.

## Tests

- `sessionJob` reads `pre_emergent`; malformed `preEmergent` parts drop; schema chain-tested
  from the oldest version.
- Every "not a mow" consumer excludes a pre-emergent (one test per audit-list consumer).
- Rate parse: `0.37`, `.37`, `0`, `100`, `abc`, three decimals.
- Opener: earliest pre-emergent of the year; delete it and the next takes over; a past-year
  pre-emergent is not an opener; the streak cut at the opener's week; longest untouched.
- Window table for each zone and both halves; 11+ none; the season row's priority table row
  by row, at the boundary dates.
- Notification scheduling: zone change reschedules; an opener cancels; past date rolls to
  next year; nothing scheduled without a zone.

## Sources

- Michigan State University Extension, timing crabgrass pre-emergence:
  https://www.canr.msu.edu/news/timing_crabgrass_pre_emergence_applications
- University of Nebraska turf, crabgrass control:
  https://turf.unl.edu/turf-advice/turf-fact-sheets-nebguides/crabgrass-and-summer-annual-grassy-weeds-control/
- NC State TurfFiles, when to apply pre-emergents:
  https://www.turffiles.ncsu.edu/2024/02/when-to-apply-preemergent-herbicides-for-turfgrasses
- Neil Sperry (DFW timing): https://neilsperry.com/2026/02/timing-critical-with-pre-emergents/
