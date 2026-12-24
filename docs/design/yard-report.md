# Monthly Yard Report spec

Status: built (#167; spec 2026-12-22, as-built notes D-121 folded in 2026-12-23), for App track item 15, backlog row "Monthly
Yard Report" (Guide, v1, M). Kent said yes 2026-12-22 to the shape in `docs/now.md` (in-app card
on Home on the 1st, one local notification, no email, no backend, months with 2+ mows only,
five sections from on-device data). Part of the redesign spec (`docs/design/redesign.md`): its
tokens, components, and rules apply unchanged. No new tokens. No Figma frame: one Home card and
one pushed screen built from existing parts (Card, Eyebrow, ListRow, the Statistics progress
gate, the WeekChart bars, outline pills). Decision: D-120.

What it is: on the 1st, Klippa reads last month's mows back to the user: how often they mowed,
the longest gap and whether it likely broke the 1/3 rule, whether long gaps cost them clipping
bags, the biggest height of cut drop, and the last 8 weeks. It attaches to the mow (every line
is computed from logged mows) and exists to raise mows per active user per month: the report
lands at the start of the next month, when the next mow is still ahead.

What it is not: no email, no server, no peer benchmarks, no score, no badge, nothing stored
except one dismissed flag. Not a fertilizer or product suggestion.

## 1. Which month gets a report

**The report month** is the previous calendar month in local time. On Dec 1 to Dec 31 it is
November; on Jan 1 to Jan 31 it is December. Only the previous month: there is no archive in
v1. When the month turns, the old report is gone and the new one takes its place (or nothing
does).

**A month qualifies** when it has at least 2 sessions whose job is a mow (`isMowJob`) with
`startedAt` inside it. Leaf cleanups and pre-emergents do not count toward the 2 and never
appear in the report. A month with 0 or 1 mows has no report: no card, no row, no
notification, no "you skipped" message. In practice that skips the dormant months (December to
February for most users) and the first report is early April for March. Nothing marks a skipped
month anywhere.

## 2. The model (pure, `src/report/`)

One pure function, `deriveYardReport({ sessions, zones, days, now })`, no I/O, which returns
null when there is no report and otherwise the values below. `days` is the grass growth daily
weather (`docs/design/grass-growth.md`), the same `DailyTemperature[]` the growth card uses.

- `month`: the report month (year and month index); `label` `November`.
- `mows`: mow-job sessions in the month, oldest first.
- `intervals`: each mow in the month paired with the mow-job session before it (which may be in
  the previous month), giving the calendar gap in days (local days between the two `startedAt`
  days) and, when the weather covers every day after the earlier mow through the later one,
  the growing days (the same `sumGrowth` as grass growth; a day missing leaves it null). The
  first mow ever has no interval.
- `usual`: grass growth's `usual` computed as of the end of the report month (`computeGrowth`
  with `now` set to the last moment of the month, so a later month's mows do not move it), or
  null while learning or with no classed grass type.

Weather coverage: the growth fetch already reaches back up to 92 days. While a report exists
(the 1st to the last day of the following month), Home's fetch asks for the full 92 days
(`MAX_PAST_DAYS`) instead of `neededPastDays`, so the report month and the 8 weeks before its
end are covered. Same single request, same cache key, no new service. An interval whose days
fall outside the weather simply has no growing days; every rule below skips it.

## 3. Free and Pro

Generation is free; interpretation is Pro. Free: the mow count, days between mows, the longest
gap in days, the height of cut drop as a fact, the 8 week chart, and season so far. Pro: every
comparison against your usual (section A's pace line, section B's 1/3 rule line), section C
entirely (it is an interpretation of bags against gaps), and section D's scalping line. Pro does
not exist yet, so everything ships to everyone with no gate and no lock (as D-103 and D-115).
The progress gates below are data gates, not Pro gates.

## 4. Home card

Placement: Home, a Card directly under the button stack (`Start mow` or `Share last mow`, then
`Log a past mow`), above the GRASS GROWTH card, 16 between cards. It shows from the 1st 00:00
local of the month after a qualifying month until the user dismisses it or the 10th ends,
whichever is first. Not shown in Home's empty state, while a mow is in progress (the banner owns
the bottom of Home), or in Home's ErrorState.

Layout, top to bottom:

1. Row: eyebrow `NOVEMBER REPORT` at the left; a close button at the right (the drawn `x`
   glyph, 18, `textMuted`, 44 pt hit area, accessibility label `Dismiss report`).
2. 12 below: `6 mows - every 5 days` in `statValue` 22 semibold `ink` (section A's numbers;
   `2 mows - 9 days apart` for exactly two).
3. 4 below: one line in 15 `textSecondary`, the first that applies, in this order:
   - section B fires (a gap over the 1/3 rule): `Longest gap: 11 days, likely more than a third`
   - section D flags a scalp: `Height dropped 3.5" to 2.25" on Nov 12`
   - otherwise: `Season so far: 24 mows - 18.5 hours`
4. 16 below: Button/Secondary full width, `See your report`. Opens the Yard Report screen.

The whole card is not a button; only the close button and `See your report` are. Dismissing
writes the month's key (`2026-11`) to `@yardwork/yard-report-dismissed` (versioned envelope,
additive, a single string). The card never returns for that month.

## 5. After it is dismissed

The report lives on Statistics until the month ends: a Card holding one ListRow, first on the
screen, above the Season Recap card when both exist (both are short; the report is newer).
Title `November report`, subtitle `6 mows - every 5 days`, the drawn chevron; the row opens the
Yard Report screen. It shows from the 1st through the last day of the month whether or not
the Home card was dismissed. Not shown in Statistics' ErrorState.

## 6. The notification

One local notification per qualifying month, through the existing `ReminderService` (a second
id, `monthly-report`, beside `pre-emergent-reminder`). No push server.

- Fires the 1st of the next month at 9:00 local (`REMINDER_HOUR`).
- Title `Your November yard report`. Body `See how November stacked up: mows, gaps, and height
  of cut.` No numbers in it: a mow logged on the 30th would make them stale.
- Scheduled by a `syncReport` run on Home focus and after a mow is saved, edited, or deleted:
  when this month already has 2 mows and permission is `granted`, schedule for the 1st of next
  month; otherwise cancel. So it is set the moment the second mow of a month is saved, and a
  delete that drops the month under 2 removes it.
- Tapping it opens Home (reuse `openHomeOnTap`); the card is near the top.
- Permission: never asked on launch and never asked for the report alone on first run. If the
  pre-emergent ask already granted it, the report uses it. If it is `undetermined`, the Yard
  Report screen ends with one text button `Get next month's report on the 1st`, which asks
  once (record the year in the same asked store as the pre-emergent ask, so the two asks share
  one per-year budget). `denied`: nothing, no Settings link.

## 7. The Yard Report screen

Route `YardReport`, pushed over the tabs (back button `Tabs` as other pushed screens). Header
title `November 2026`. Ground `background`, cards `surface`, 16 between cards, screen padding
16. Five cards in this order. Each card has an eyebrow and follows the gate rule from Statistics:
a section with too little data shows its eyebrow, the 3 segment progress gate or a one-line
unlock hint in 15 `textSecondary`, never an empty card and never a null.

### A. MOWS (free count, Pro pace line)

- `6` in `heroValue` 40 bold `ink`, `mows` (`mow` never appears: a report has at least 2) in 17
  `textSecondary` on the same baseline.
- 8 below: `Every 5 days on average` in 15 `ink`: the mean calendar gap of the month's
  intervals, rounded to a whole day. A mean under 1.5 reads `Daily on average`. With exactly 2 mows: `9
  days apart`.
- 12 below, the pace line (Pro), comparing the median growing days of the month's intervals that
  have growing days with `usual`, in 15 medium:
  - within 15 percent either side: `On your usual pace` (`primary`)
  - more than 15 percent above: `Slower than your usual - 7.4 growing days vs 6.2` (`ink`)
  - more than 15 percent below: `Quicker than your usual - 4.9 growing days vs 6.2` (`ink`)
  - no usual yet: the 3 segment gate (`1 of 3`) and `Log 2 more mows to learn your pace` (the
    growth card's own copy and count)
  - no classed grass type: `Set a grass type to compare with your pace` as a `primary` text link
    to the Lawn tab
  - usual known but no interval in the month has weather: no line

### B. LONGEST GAP (free days, Pro 1/3 rule line)

The month's interval with the most growing days; if none has growing days, the one with the
most calendar days.

- `11 days` in `statValue` 22 semibold `ink`, then `Nov 3 to Nov 14` in 15 `textSecondary` on
  the same baseline (`formatMowDay` without the year, joined by ` to `).
- 8 below, the 1/3 rule line (Pro), when the gap has growing days and `usual` exists:
  - growing days at least 1.5 times `usual` (`RAISE_DECK_FACTOR`, the same threshold that raises
    the deck in Smart checklists, D-117): `9.8 growing days - 1.6x your usual. At 3" that
    likely took off more than a third.` in 15 `ink`. The height is the HOC of the mow that ended
    the gap; without one, `That likely took off more than a third.` Then 8 below, in 13
    `textSecondary`: `Next time, raise the deck a notch for the first cut back.`
  - under 1.5 times: `6.9 growing days - within your usual pace.` in 15 `textSecondary`
  - no usual or no growing days: no line (the days stand alone; section A carries the hint)

### C. CLIPPINGS (Pro)

Compares bags after short and long gaps over the 8 weeks ending at the month's last day (enough
mows to say something; one month rarely has them). A mow counts when it recorded
`clippingBags` (a recorded `0` counts) and its interval has growing days. Short: under `usual`.
Long: `usual` or more.

- Ready (`usual` exists and at least 2 counted mows on each side): two cells side by side, as
  the LIFETIME grid on Statistics: `1.5` `bags after short gaps` and `3.2` `bags after long
  gaps` (means, one decimal; `bag` never singularized for a mean). 12 below, in 15 `ink`: `Long
  gaps filled 1.7 more bags a mow.`; when long is not higher: `Gap length did not change your
  bags.` (no tip).
- Gated: `Record bags after 2 short and 2 long gaps to compare` with a count under it in 13
  `textMuted`: `1 short, 0 long so far`. With no usual: `Log 2 more mows to learn your pace`
  (the same hint as A). With no grass type, the section is the hint `Set a grass type to see
  this` (no link; section A carries it).

### D. HEIGHT OF CUT (free drop, Pro scalping line)

Over the month's mows in order, plus the last mow before the month, each pair of consecutive
mows that both set `hocInches`. The biggest drop is the largest decrease from one to the next.

- A drop of 0.25" or more: `3.5" to 2.25"` in `statValue` 22 semibold `ink`, then `Nov 12` in
  15 `textSecondary` on the same baseline (the day of the lower cut).
  - Scalping line (Pro), when the new height is at most two thirds of the old (a third or more
    off at once): 8 below, an outline pill `Scalping risk` (`ink` text on `outline` edge; it
    carries information, so outline, not filled), then 8 below in 15 `ink`: `Taking a third or
    more off the height at once can scalp the turf. Step down over two or three mows.`
  - Under a third: 8 below, `A gradual drop.` in 15 `textSecondary`.
- No drop of 0.25" or more: `Steady at 3"` (the month's most frequent HOC; ties take the
  latest) in `statValue`, and `No height drops this month.` in 15 `textSecondary`.
- Fewer than 2 qualifying mows with a height set (including the one before the month): `Set a
  height of cut on 2 mows to track drops` in 15 `textSecondary`.

### E. LAST 8 WEEKS (free)

- The WeekChart with 8 bars instead of 12, minutes per local week (D-109), the week holding the
  month's last day as the rightmost bar in `primary`, earlier bars `chartBarPast`, axis labels
  the first week's Monday and `Nov 30` (the month's last day, not `This week`). Dormant weeks
  draw as the main chart does.
- 16 below, two cells: `24` `mows this season` and `18.5` `hours this season` (season = the
  calendar year, as D-103; mows count mow jobs, hours count every session, as the Season
  Recap). Through the month's last day, not today.

Under E, 24 below the last card, when permission is `undetermined` and not asked this year:
Button/Text `Get next month's report on the 1st` (section 6).

## 8. States

| State | Home | Statistics | Yard Report screen |
|---|---|---|---|
| Report exists, 1st to 10th, not dismissed | card | row | as above |
| Dismissed, or 11th to month end | no card | row | as above |
| No qualifying last month | no card | no row | not reachable |
| Weather loading | card (A count only; line 3 falls to season so far) | row | A to E render; Pro lines show `--` in `textMuted` until the weather lands |
| Weather failed, cache exists | card | row | computed from the cache |
| Weather failed, no cache | card | row | A count, B days, D, and E render. Section A's pace line is replaced by `Could not load the weather.` and a `Try again` text button; B has no 1/3 line; C shows only its eyebrow and `Needs the weather.` |
| Log failed to load | ErrorState, no card | ErrorState, no row | ErrorState |
| Mow in progress | no card | row | as above |

As built (D-121), where the spec was silent:

- Two mows on the same day: the interval reads `on the same day` and has no growing days, so it
  never counts as a 0 day gap in A, B, or C.
- A mean gap under 1.5 days reads `daily` on the Home card (`6 mows - daily`), matching A's
  `Daily on average`.
- While the weather loads, the Home card's line 3 drops only the 1/3 rule line (it needs the
  weather); a scalp line still shows, so the card does not flip from season to scalp when the
  weather lands.
- No lawn coordinate behaves as `Weather failed, no cache`.
- A failed dismiss write shows an Alert (`Could not dismiss the report` / `Try again in a moment.`) and keeps
  the card.
- On the 1st before 9:00, a sync keeps that morning's notification for last month instead of
  cancelling it because this month has no mows yet.
- Section D compares consecutive mows that set a height, skipping a mow that did not.

## 9. Privacy

Nothing new leaves the phone: the report reads the log and the grass growth weather that is
already fetched (the fetch window grows, the coordinate and service do not change), and the
notification is local. No site or privacy change.

## 10. Build split

One PR is fine (M): the pure `deriveYardReport` with its tests, the dismissed key, the Home
card, the Statistics row, the `YardReport` screen, the 92 day fetch while a report exists, and
`syncReport` with its notification id.

Tests: the month qualifies at 2 mow jobs and not at 1, and leaf cleanups and pre-emergents never
count; the window is the 1st 00:00 to the last day 23:59 local and the Home card ends at the
10th; dismissing hides the card for that month only; an interval spanning the month boundary
pairs with the last mow before the month; the usual is computed as of the month's end; the
pace line's 15 percent edges; the 1.5x edge in B, with and without an HOC; C's gate at 2 and 2
and its 8 week window, a recorded `0` counted; D's 0.25" and two thirds edges and the steady
case; E's 8 local weeks ending at the month's last day; season so far stops at the month's last
day; `syncReport` schedules at the second mow and cancels on a delete under 2 and without
permission; no numbers in the notification body.

Look at it on a real phone first: the Home card's three lines at a small phone's width (line 3
is the longest copy on Home), and the 8 bar chart, which reuses a 12 bar layout.
