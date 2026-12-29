# Grass growth spec (mow timing from temperature)

Status: built (#154, #155; spec 2026-12-15, as-built notes 2026-12-17), for App track item 11, backlog row
"Cadence recommendations (GDD)" (Guide, v1, L). Part of the redesign spec
(`docs/design/redesign.md`): its tokens, components, and rules apply unchanged. No new tokens.
No Figma frame: it is one Home card built from existing parts (Card, Eyebrow, the Statistics
progress gate, ListRow text styles).

What it does: after each mow, Klippa counts how much growing weather the lawn has had, and
once it knows the user's own rhythm it says when the next mow is due. It attaches to the mow
(the count starts at the last mow and resets at the next one) and it exists to raise mows per
active user per month.

What it is not: no fertilizer advice, no watering advice, no notification (a later item if
it earns one), no soil temperature, no product names.

## 1. The model: growing days (D-115)

Growth potential (PACE Turf; Gelernter and Stowell 2005), not plain GDD. GDD keeps climbing in
heat that stalls cool-season turf; growth potential falls off on both sides of the grass
type's optimum, which is what a Fescue lawn in July does.

For each local day: `T` = (high + low) / 2, in C. `GP = exp(-0.5 * ((T - Topt) / v)^2)`, 0 to 1.

| Grass type (zone `grassType`) | Class | `Topt` | `v` |
|---|---|---|---|
| Bermuda, Zoysia, St. Augustine, Centipede, Buffalo | warm | 31 C | 7 |
| Fescue, Kentucky Bluegrass, Ryegrass | cool | 20 C | 5.5 |
| Other, or none set | no class | | |

The lawn's class is the class of its largest zone (by `areaSqFt`) that has a classed grass
type. No classed zone: the card is gated (state table below).

**Growing days** = the sum of GP over each whole local day after the last mow's day, up to and
including today (today counts as a whole day; a forecast high and low stand in for the rest of
it). One growing day is one day of ideal growing weather. One decimal in all copy (`4.8`).

The last mow is the newest session whose job is a mow (`isMowJob`); leaf cleanups and
pre-emergents do not reset the count.

**Your usual**: the median growing days across the user's last mow-to-mow intervals, up to 5,
that qualify: both mows inside the 92 days the service returns, gap of 2 to 21 days (shorter is
a redo, longer is a vacation or a lost log), and at least 1.0 growing day (not dormant).
Fewer than 3 qualifying intervals: no usual yet (gated). One decimal.

**Due date**: walk the forecast (up to 15 days) adding each day's GP to today's growing days;
the first day the total reaches your usual is the due day. Already at or past it: due now. Not
reached within the forecast: not due for 2+ weeks.

**Last mow older than the weather (D-116)**: when the last mow is older than the 92 days the
service returns, growing days count from the oldest day there is, and the count line ends
`counting since <date>` (for example `counting since Sep 17`) instead of `since <last mow>`.
The card is not gated: early spring after a winter off is when the count matters most. Your
usual and the due date follow the normal rules (the long gap never qualifies as an interval).

**Dormant**: the last 7 days' growing days sum to less than 0.7 (an average under 0.1 a day).
A dormant lawn shows no due line. This is weather-based on purpose; the streak's calendar
dormancy (D-110) answers a different question.

Put all of this in one pure module (`src/growth/`), no I/O, fed by the
`DailyTemperatureService` result, the zones, the log, and `now`.

## 2. Free and Pro

The guardrail: generation is free; interpretation is Pro. Here the growing days count and the
dormant fact are generation (a measurement of the weather at the lawn): free. Your usual, the
progress bar against it, and the due date are interpretation: Pro. Pro does not exist yet, so
everything ships to everyone with no gate and no lock, as with the Season Recap (D-103); the Pro
parts are listed here for the day Pro is designed. When Pro ships, a free user sees the count
and the dormant line and none of the usual, bar, or due copy.

## 3. Home card

Placement: Home, a Card under the button stack (`Start mow` or `Share last mow`, then `Log a
past mow`), 16 above the `ALL TIME` eyebrow. Not on the Mow tab: Ready keeps `Last mow 5 days
ago`, so the recommendation lives in one place. Not shown in Home's empty state (no mows), while
a mow is in progress, or in Home's ErrorState.

Layout, top to bottom:

1. Row: eyebrow `GRASS GROWTH` at the left; `since Dec 5` (the last mow's day,
   `formatMowDate` without the year) in 13 `textSecondary` at the right.
2. 12 below: the count in `statValue` 22 semibold `ink` (`4.8`), then `growing days` in 15
   `textSecondary` on the same baseline, then an info button (the HOC info glyph, 18) that opens
   an Alert: title `Growing days`, body `One growing day is a day of ideal growing weather for
   your grass type. Cool or very hot days count for less. Your usual is how many growing days
   you let pass between mows.`
3. 12 below: a 6 pt bar, radius 3, `track` trough, `primary` fill at growing days / usual,
   capped at full.
4. 8 below: the status line, 15 medium.

| State | Count row | Bar | Status line |
|---|---|---|---|
| Due later | `4.8 growing days` | partial | `Due about Thu - you usually mow at 6.2` (`textSecondary`; the weekday for a day within 6 days, `Dec 22` beyond) |
| Due today | count | full | `Due today` (`primary`) |
| Due now (past it) | count | full | `Due now - 1.4 past your usual` (`primary`) |
| Beyond the forecast | count | partial | `Not due for 2+ weeks` (`textSecondary`) |
| Learning (fewer than 3 intervals) | count | the 3 segment progress gate from Statistics in place of the bar, `1 of 3` | `Log 2 more mows to learn your pace` |
| Dormant | count | none | `Grass is dormant - growth has stalled this week` (`textSecondary`) |
| No grass type | no count | none | `Set a grass type to see grass growth` as a `primary` text link; opens the Lawn tab |
| No coordinate (no lawn and no location) | no count | none | `Draw your lawn to see grass growth` as a `primary` text link; opens lawn drawing |
| Loading, nothing cached | `--` in `textMuted` | none | none |
| Fetch failed, cache exists | the cached values | as cached | the cached line, then ` - updated Dec 14` |
| Fetch failed, no cache | no count | none | `Could not load the weather.` and a `Try again` text button |

The whole card is not a button; only the links, the info glyph, and `Try again` are. In Learning
and Dormant the count still shows: the measurement is free and true either way.

As built (D-116), where the table was silent:

- The card and the fetch need a logged mow and a classed grass type. No request is sent for a
  card that cannot use it.
- The fetch reaches back at least 6 days, so the dormant line works with a single mow.
- A forecast that stops short of 15 days without reaching the usual shows no due line (the
  count and bar still show). `Not due for 2+ weeks` needs the full 15 days.
- Cached values after a failed fetch, when the cached state has no due line, read `Updated Dec
  14` alone in `textSecondary` instead of a line plus ` - updated Dec 14`.
- A day missing inside an otherwise good response renders like `Fetch failed, no cache`
  (`Could not load the weather.` and `Try again`). Decided 2026-12-17: keep it. Open-Meteo gaps
  are rare and usually fill on the next request; guessing a missing day would put a made-up
  number in a free measurement.

## 4. Data and privacy

- Coordinate: the same one the weather stamp uses (lawn center, else last known location),
  rounded to about 1 km inside the service (`coarseCoordinate`, D-114).
- Fetch: when Home is shown and the cache is older than 6 hours or from another local day.
  Range: from the day after the oldest mow the model needs (the 6th newest mow, capped at 92
  days back) through 15 days ahead.
- Cache: a new key `@yardwork/growth/daily`, envelope `{ v: 1, fetchedAt, days }`, the service's
  days as returned. Tolerant read (a malformed day is dropped and dev-logged). Additive.
- Analytics: none new. Never send growing days, the due date, or the coordinate.

### Site copy, in the same PR as the first build that calls the service

Policy changes before the build that collects ships. The app PR edits `site/privacy.html` and
`site/trust.html` together (standing rule), with these exact texts.

`site/privacy.html`, Weather section: replace the paragraph with two.

`When you save a mow, the app looks up the current temperature, humidity, and conditions so
they can be shown on that mow. To do that, your device sends OpenWeather a single coordinate:
the center of your traced lawn, or your last known location if you have not traced a lawn and
have already allowed location access, rounded to about half a mile. The request also carries
your IP address and our OpenWeather key. It does not include your name, your email, or any
Klippa ID. The result is saved on your device with the mow. See the <a
href="https://openweather.co.uk/privacy-policy">OpenWeather privacy policy</a>.`

`To show how much your grass has grown since your last mow, the app also asks Open-Meteo for
the daily high and low temperatures at your lawn, for recent weeks and the next two. Your device
sends Open-Meteo the same coordinate, rounded to about half a mile, and your IP address. There
is no key and no account, and the request includes nothing about you or your mows. The answer
is kept on your device. See the <a href="https://open-meteo.com/en/terms">Open-Meteo terms and
privacy policy</a>.`

Superseded 2026-12-29 (item 18a): daily weather now goes through our own endpoint, so the live text
in `site/privacy.html` and `site/trust.html` differs from the drafts here. Edit those, not these.

Bump the effective date to the day it merges.

`site/trust.html`, "What leaves your device": change `Only in these five cases.` to `Only in
these six cases.`, add `rounded to about half a mile` after `allowed location access` in the
OpenWeather item, and add this item right after it:

`<li><span class="who">One coordinate, to Open-Meteo</span><span class="when">When Home shows
grass growth, at most every few hours</span><p>The same rounded coordinate, so the app can get
daily high and low temperatures for your lawn. The request also carries your IP address. It
includes nothing about you or your mows, and needs no account.</p></li>`

Rounding note: `coarseCoordinate` rounds to the nearest hundredth of a degree, which leaves the
sent point at most about 0.8 km (half a mile) from the real one. "About half a mile" is the
honest plain phrase; do not write "1 km".

## 5. Build split

1. The pure model (`src/growth/`) with its tests. No UI.
2. The Home card, the cache, the first call to the service, and the site copy above, in one PR.

Tests: GP at `Topt` is 1 and falls symmetrically; the class picks the largest classed zone and
ignores `Other`; growing days start the day after the last mow and ignore leaf cleanups and
pre-emergents; your usual drops intervals under 2 or over 21 days and under 1.0 growing day and
takes the median of up to 5; the due walk returns today, a future day, or beyond the forecast;
dormant under 0.7 in 7 days; every state row above renders its copy; the cache is used when the
fetch fails and is refetched after 6 hours or a new local day.

Status: both steps shipped (#154 the model, #155 the card), plus D-116 above.

## Sources

- Gelernter, W. and Stowell, L. (2005), "Improved overseeding programs: 1. The role of weather",
  Golf Course Management (the growth potential model; cool-season optimum 20 C, variance 5.5;
  warm-season 31 C, variance 7).
- Open-Meteo terms: https://open-meteo.com/en/terms
