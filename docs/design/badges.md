# Badges and the monthly challenge spec

Status: ready to build after launch (design track, 2027-01-01). Backlog row "Badges &
achievements" (v1.5, M, "skew toward effort badges over rarity badges"). The monthly challenge
was added to this row by Kent on 2027-01-01. Nothing here goes into v1 or the January 16 freeze.

Decision: D-141. The redesign spec (`docs/design/redesign.md`) applies for tokens, components
and rules. There are no new color tokens. There is no Figma frame: everything is built from
Card, Eyebrow, DisplayText, ListRow, Pill, Button and one new component, `BadgeMedallion`.

What it is:
- **Badges:** every badge is earned by logging. Counts, hours, area, streaks and a steady height
  of cut. No badge rewards luck, a date, a rare event or mowing more than the grass needs.
- **The monthly challenge:** in each growing month, keep every gap between mows under your
  lawn's limit. Finish the month and you keep its badge. The goal is consistency, not mow
  count. Days when the grass is not growing, and rain days, do not count against you.

What it is not: no points, no levels, no leaderboard, no badges from other people, no badge
share card (later, if the digest asks), no notifications, no change to Home (the Home thread
owns it).

## 1. The badge set

Each family has tiers. Only the next unearned tier of a family is shown, so there is never a
wall of grey.

| Family | Tiers | Counts | Medallion value / unit |
|---|---|---|---|
| Mows | 1, 10, 25, 50, 100, 250 | sessions with job `mow` | `25` / `MOWS` |
| Streak | 4, 8, 12, 26 | longest week streak (`deriveStats().longestStreakWeeks`) | `8` / `WEEKS` |
| Hours | 10, 25, 50, 100 | sum of `durationSeconds` over every job, in hours | `25` / `HOURS` |
| Area | 100,000 / 500,000 / 1,000,000 / 5,000,000 | sum of `coveredAreaSqFt` per mow-job session, current zones | `500K` / `SQ FT` |
| Dialed in | 10 | 10 mow-job sessions in a row with the same `hocInches` (a mow without HOC breaks the run) | `10` / `SAME HOC` |
| Season open | one per year | the year's Season Opener (`isSeasonOpener`) | `2027` / `OPENED` |
| Challenge | one per finished month | section 4 | `APR` / `2027` |

**Names** (ASCII, shown under the medallion and in the Mow saved row):
- Mows: `First cut` for 1, otherwise `10 mows`, `25 mows` and so on.
- Streak: `4-week streak`.
- Hours: `10 hours`.
- Area: `100K sq ft`, `1M sq ft`.
- Dialed in: `Dialed in`.
- Season open: `2027 season open`.
- Challenge: `April 2027`.

**Earned date:** the `startedAt` day of the session that crossed the line.

**Derived, not stored.** Badges are computed from the log by a pure `deriveBadges(mows, zones)`
that returns earned badges with their dates, plus the next tier of each family with progress.
Editing or deleting a mow can take a badge back, and that is honest. Only the challenge months
are stored (section 5), because the weather they depend on ages out after 92 days.

**Area** uses the current zones, like every other area stat. With no lawn drawn, the Area
family is hidden and the Stats count leaves it out.

## 2. The medallion (`BadgeMedallion`)

- A 56 circle.
- Inside, centered: the value in DisplayText 20 bold, over the unit in 9 semibold with
  letter-spacing 0.5, both one line.
- **Earned:** `primary` fill, value and unit in `textOnColor`.
- **Next tier, not earned:** `background` fill, value in `ink`, unit in `textSecondary`. Under the
  caption, progress in 11 `textSecondary`: `18 of 25`.
- **Just earned, on Mow saved only:** the earned medallion with a 3 px gradient ring
  (`brandGradientStart` to `brandGradientEnd`) 3 px outside it. This is a celebration, the one
  place the gradient is allowed here.
- **Caption** under the circle, 6 below: the name in 13 semibold `ink`, then the date in 11
  `textSecondary` (`Apr 12, 2027`). Two lines max, centered, 88 wide.
- **Accessibility:** one element with the label `25 mows, earned April 12, 2027`, or
  `25 mows, 18 of 25`.

## 3. Where badges show

**Stats: a `BADGES` card**, placed after the month report row and the season card, before
`LAST 12 WEEKS`.
- The top line has the eyebrow `BADGES` at the left, with the count `7 earned` in 13
  `textSecondary` and a 16 chevron at the right.
- 12 below: the four newest earned medallions in a row, spaced evenly.
- **With none earned:** the `First cut` medallion in its not-earned state and the line `Log your
  first mow to earn your first badge.` This only shows on an empty log.
- The whole card is one pressable (role `button`, label `Badges, 7 earned`) that pushes `Badges`.

**The Badges screen (route `Badges`)**
- The header title is `Badges`. The ground is `background`.
- One Card per family, in the table's order. Each has the eyebrow (`MOWS`, `STREAK`, `HOURS`,
  `AREA`, `DIALED IN`, `SEASON OPEN`, `MONTHLY CHALLENGE`) and a wrapping three-column grid of
  medallions: the earned ones, oldest first, then the next tier.
- The Challenge card also carries the current month's challenge (section 4) at its top, when a
  challenge is running.
- A family with nothing earned and no next tier (Season open before the first opener,
  Challenge before April) shows one line: `Log your first pre-emergent of the year.` or `Starts
  in April.`
- **States:** a failed log read shows the screen's ErrorState through `useAsyncResource`. There
  is no loading spinner beyond the standard one.

**Mow saved**
- For each badge this save earned (the badges in `deriveBadges(all)` and not in
  `deriveBadges(all without this mow)`), show a row under the stat cells, 16 below: the
  just-earned medallion scaled to 40 (the ring scales with it), then `New badge` in 13
  `textSecondary` over the name in 17 semibold `ink`.
- With two or more, show the first (in table order) and `+1 more` in 13 `primary` after the
  name. It is not tappable.
- There is no row on an edit or a late log of an old session that earns nothing new.

## 4. The monthly challenge

**Months:** April through November, the months the streak already treats as growing
(`DORMANT_MONTHS` in `deriveStats.ts` is December through March). One rule for both.

**The goal: no gap over N counted days.** N depends on the lawn's grass class
(`lawnGrassClass`) and the month:

| Month | Warm season | Cool season | No grass type |
|---|---|---|---|
| Apr | 10 | 7 | 10 |
| May | 7 | 7 | 7 |
| Jun | 7 | 10 | 7 |
| Jul | 7 | 14 | 7 |
| Aug | 7 | 14 | 7 |
| Sep | 7 | 7 | 7 |
| Oct | 10 | 7 | 10 |
| Nov | 14 | 10 | 14 |

Why: warm-season grass peaks in summer and needs a cut about weekly to stay under the 1/3 rule.
Cool-season grass slows in summer heat, and mowing it often then stresses it, so the limit
opens up. Shoulder months get room in both.

**Counted days.** A gap is the number of counted days from the day after one mow through the
day of the next mow. A Saturday to Saturday gap is 7. A day is not counted (the pause) when:
- **The grass is not growing:** that day's growth potential (`growthPotential` for the lawn's
  grass class, from the weather days the app already fetches) is under 0.1. A cold snap in
  April or summer dormancy in a fescue lawn pauses the count by itself.
- **It rained:** that day's `rainIn` is 0.25 or more, the same line the wet-grass checklist item
  uses. Nobody should be pushed to mow wet grass.

A day with no weather data is counted. With no grass type, only rain pauses.

**The rules:**
- Only job `mow` counts. Leaf cleanups and pre-emergents do not end a gap.
- **Start of the month:** the first gap starts counting on the 1st. A new month is a fresh start;
  March's last mow does not count against April.
- **Finished:** when the month ends with no gap over N, including the open gap from the last mow
  through the last day of the month.
- **Missed:** as soon as any gap reaches N + 1 counted days. A missed month stays missed.
- **Void:** a month with fewer than N counted days in total (a wet, cold April). It has no badge
  and no miss, and the card says so.

**Ease this month (the adjustable goal).** Once per month, before the month is missed, the
person can add 3 days to N. This is for a week away or a busy stretch that rain did not cover.
A finished eased month earns the same badge: the goal is consistency, not purity.

**The challenge card** sits on the Badges screen, in the Challenge card, and is mirrored on Stats
inside the `BADGES` card, under the medallions, while a month is running.
- Eyebrow: `APRIL CHALLENGE`.
- Title, 17 semibold `ink`: `No gap over 10 days`, where the number is N after any ease.
- The status line, 15, depends on the state:

| State | Line | Color |
|---|---|---|
| On track, gap open | `Mow by Sat, Apr 12 to stay on track.` | `textSecondary` |
| On track, 2 or fewer counted days left on the gap | `Mow by tomorrow to stay on track.` or `Mow today to stay on track.` | `ink` |
| No mow yet this month | `Mow by Thu, Apr 10 to stay on track.` (the 1st plus N - 1 counted days) | `textSecondary` |
| Finished (month over, shown until the 7th of the next month) | `Done. April is yours.` | `primary` |
| Missed | `Missed - a 12-day gap. Next month is a fresh start.` | `textSecondary` |
| Void | `Too cold and wet to count this month.` | `textSecondary` |

- The "Mow by" date assumes every day ahead counts. Rain or a cold day moves it later on its
  own the next day. It never promises a forecast.
- **Progress:** under the line, an outline Pill with `Longest gap 5 of 10 days`. An outline pill
  carries information.
- **Ease:** a text Button `Ease this month - 3 more days`, shown while on track and not yet
  eased. It opens Alert `Ease April's goal?` / `Your limit goes from 10 to 13 days for the rest
  of April. You can do this once a month.` with `Cancel` and `Ease goal`. If the save fails:
  Alert `Could not save` / `Please try again.`
- **Out of season** (December through March): there is no card. The Challenge family on the
  Badges screen says `Starts in April.`

## 5. Storage

Key `@yardwork/challenge`, with the version envelope: `{ version: 1, months: Record<'YYYY-MM',
{ eased: boolean; result?: 'finished' | 'missed' | 'void'; goalDays?: number; longestGap?:
number } }>`.
- Written through a `ChallengeRepository` on the write queue.
- `eased` is written when the person eases.
- A result is frozen the first time the app computes a month that has ended (usually the first
  open on or after the 1st), with the goal and longest gap it ended on. From then on, that
  month reads from storage, never from weather that has aged out.
- A missed month is also frozen at the moment it is missed, so a later edit that shortens the
  gap can un-miss it only while the month is still running (recompute before freezing).
- **Malformed reads:** a bad month entry is dropped and dev-logged; a bad envelope reads as empty.
  A month with no stored result and weather that no longer covers it is void, never a guess.
- Challenge badges come from the stored `finished` months, plus the running month once it ends.

This is a new key, so there is no migration.

## 6. Free and Pro

Badges and the challenge are celebration, which the guardrail puts in Pro. Pro does not exist
yet, so this ships to everyone and is listed as a Pro candidate for the day Pro is designed,
the same as the season recap (no gate, lock or `Pro` label now). When Pro is designed, weigh
this against the one metric: the challenge exists to bring people back to log, so gating it may
cost more mows than it earns.

## 7. Privacy

Everything is computed on the phone from the log and the weather days already fetched. One
new local key. Nothing is sent. No policy change.

## 8. Build split

**PR 1, badges (M):**
- `deriveBadges` and `BadgeMedallion`
- the Stats `BADGES` card, the `Badges` screen and the Mow saved row
- the Challenge family shows `Starts in April.`

**PR 2, the challenge (M):**
- `challengeGoalDays`, `countedDays` and `challengeStatus` (pure)
- the challenge repository and freeze
- the card on the Badges screen and in the Stats card, and Ease
- challenge badges

Both are SVG-free React Native with no native change. Build them after the January 26
submission. PR 2 must be on TestFlight before April 1.

**Tests, PR 1:**
- Every tier's boundary (9 and 10 mows).
- Leaf cleanups and pre-emergents count for hours but not mows, area or Dialed in.
- A mow without HOC breaks Dialed in, and so does a changed HOC.
- Area is hidden with no zones.
- The earned date is the crossing session's day.
- Deleting the crossing mow takes the badge back.
- Newly earned on Mow saved: none, one, two (with `+1 more`), and none on an old late log.
- Medallion labels. The empty-log state. ErrorState on a failed read.

**Tests, PR 2:**
- The goal table for every month and class, and out of season.
- Counted days: growth under 0.1 pauses, rain at 0.25 pauses and at 0.24 does not, and a day with
  no weather counts.
- Saturday to Saturday is 7. The first gap starts on the 1st.
- Finished at month end. Missed at N + 1. Void under N counted days.
- Ease adds 3, only once, not after a miss.
- Freeze on the first compute after the month ends. A frozen month ignores changed weather.
- A malformed stored month is dropped.
- Each status line, including today and tomorrow.
- The Ease Alert, and its save failure.

**Look at it on a real phone first:**
- The medallion value at 20 bold inside 56: `500K` and `2027` are the widest.
- The Mow saved row with the gradient ring at 40.
