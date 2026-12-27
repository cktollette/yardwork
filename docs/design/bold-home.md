# Bold Home: photo, map, and slanted numbers

Status: approved by Kent 2026-12-27 (D-130). Ready to build. Pillar: Prove. v1, before the
2027-01-16 freeze. Three PRs (below).

Mockup: https://claude.ai/artifact/YJSp2UQjjjr2oAG3qCyuB4 (six frames: today, winter, new user,
in season, and two for the iPhone widgets). Where the mockup and this file disagree, this file
wins. This file replaces the Home section of `redesign.md`. Every other screen keeps `redesign.md`.

Why: Kent, 2026-12-26: Klippa "lacks the pop/pizazz/engaging feel of how Strava feels". The first
mockup was illustrated; Kent asked for less "cartoony". So: the energy comes from the user's own
lawn and from the type. No illustration, no stickers, no tilted elements, no neon.

## The idea

The top of Home is a picture of the user's lawn, edge to edge, under the status bar, with the
number they earned on it or under it. Below it, quiet white cards.

Picture, first that exists:

1. **Photo.** The After photo the hero is about (see each hero).
2. **Map.** Mapbox satellite with the traced zones outlined.
3. **Plain.** `deepGreen` ground, no picture. Never a stock photo, never an invented lawn.

## Tokens

Colors (`src/theme/colors.ts`):

| Token | Value | Job |
|---|---|---|
| `deepGreen` | `#173F2B` | ground of the season card and of a hero with no picture |
| `seasonBar` | `#66B287` | odd bars on the season card |
| `seasonBarAlt` | `#4F9270` | even bars on the season card |
| `seasonBarLatest` | `#BFE36A` | the latest mow's bar, and nothing else |
| `growthArea` | `#DCE9E1` | the area under the growth curve |
| `heroScrim` | `rgb(12, 28, 18)` | the scrim over a hero picture, by the opacities below |

Text on a picture uses the existing `onPhoto` and `onPhotoSecondary`. The gradient rule does not
change: a full streak ring and the mark only.

Type: `assets/fonts/KlippaDisplay.ttf` is in the repo. It is Archivo Italic at weight 800 and
width 112, ASCII only, under the SIL Open Font License (`assets/fonts/OFL.txt`; keep the two
together). It matches the slant of the wordmark. Load it with `expo-font` before the splash hides. If the load
fails, dev-log it and fall back to the system font at weight 800 italic: the app must open.

- One component, `DisplayText`, sets the family, `letterSpacing` -0.025 em, line height 1.15 (a
  tighter box can clip slanted glyphs on iOS), and right padding of 0.08 em for the overhang.
- It is for numbers the user earned and for the one-word answers on Home (`Dormant`, `Thursday`).
  Never for labels, buttons, body text or headers.
- It does not set `fontWeight` or `fontStyle`: the file is already heavy and slanted, and iOS would
  look for a face that does not exist.
- New sizes: `heroSeason` 70, `heroSession` 68, `heroLawn` 56, `cardDisplay` 46, `cardDisplayUnit`
  22, `cardWord` 36, `cardWordSmall` 30, `heroStat` 24. Dynamic Type is capped at 1.2 on these,
  with `adjustsFontSizeToFit` on one line.
- Labels are 14 medium, sentence case, `textSecondary`. Home has no uppercase eyebrows any more
  (the Yard Report card included).

Cards: `surface`, radius 16 on Home, padding 18, 12 between cards. No border, no shadow.

## Hero: which one

| When | Hero |
|---|---|
| No session logged | Lawn hero |
| A Season Recap exists (Dec 1 to the end of Feb, D-103), no session this week, no mow running | Season hero |
| Everything else | Session hero |

### Season hero (560 tall)

- Picture: the newest After photo from a mow in the recap year, else the map, else plain.
- Scrim, top to bottom: `heroScrim` 0.42 at 0, 0 at 24 percent, 0 at 40 percent, 0.86 at 88 percent.
- White wordmark, 22 tall, centered, 12 under the safe area.
- Bottom block, 20 from the edges: `Your 2026 season` (16 semibold), `10 mows` (`heroSeason`;
  `1 mow`), then up to three stats divided by 1 px white rules at 35 percent: hours (`recapTime`),
  sq ft (dropped with no lawn), longest streak as `week streak`. All from `deriveSeasonRecap`.
- `See your season`: white fill, `ink` text, 50 tall. Opens the Season Recap share sheet, as the
  Home row does today. That row goes away.

### Session hero

- Picture 452 tall: the session's After photo, else the map, else plain at 200 tall. Scrim at the top only
  (0.62 to 0 at 26 percent) for the wordmark.
- Under it, on `surface`, padding 20: label, duration (`heroSession`), and the streak ring (82,
  band 8) with `week streak`. The ring stays binary, as today.
- Label: `Mowed today`, `Mowed yesterday`, `Mowed Thu` within 6 days, else `Last mow - Dec 6`. A leaf cleanup
  reads `Leaves cleared ...` / `Last leaf cleanup - ...`; a pre-emergent `Pre-emergent down ...` /
  `Last pre-emergent - ...`.
- Status line under the duration, 14, only when it is not the good state: the strings Home has
  today (`Mow to keep your streak`, `Streak on hold for winter`, `Start a new streak`,
  `Mowing now`). The outline pill goes away.
- Stats: the first three the session has, from sq ft covered, height of cut, bags, steps. Fewer is
  fine; none drops the row. Never a dash.
- The filled button sits in this block: `Share last mow` (or `Share leaf cleanup` / `Share
  pre-emergent`) when this week has a session, else `Start mow`. None while a mow runs.
- The picture and the block open Mow detail; the button and the map's attribution keep their own taps.

### Lawn hero (560 tall)

- With zones: the map, scrim 0.6 / 0 at 24 / 0 at 38 / 0.92 at 78 percent. `Your lawn`, `6,200 sq ft`
  (`heroLawn`), `Log your first mow to start your season.`
- With no zones: plain, 380 tall. `Your season`, `0 mows` (`heroLawn`), the same line, and the link
  `Draw your lawn`.

### The map

- `@rnmapbox/maps`, satellite style, every gesture off, camera fitted to the zones' bounds with 24
  padding (more at the bottom where text sits). One `ShapeSource` with one id for all zones, never
  swapped. White 2.5 px outline, `greenLight` fill at 16 percent. For a session, only the zones it covered.
- Mapbox's logo and attribution button must stay visible and tappable (its terms). Put them above
  the text block, never under it or under the scrim's dark end.
- One live map on Home at most. While it loads, or offline, show plain with `LawnArt` on it. A map
  failure is never an error screen.
- The privacy policy already covers it ("When the map loads..."), but until now the map loaded only
  while drawing. Check `privacy.html`, `trust.html` and the label note in `docs/launch/app-store.md`
  still read true, and fix them in the same PR if not.

## Under the hero

1. Season hero and Lawn hero only: `Start mow` (filled, 54), then `Log a past mow` (text). Under a
   Session hero only `Log a past mow` shows. Neither shows while a mow runs.
2. Yard Report card (1st to 10th), same content and rules, new card style.
3. Pre-emergent card.
4. Grass growth card.
5. Season card.
6. Last session card, under a Season hero only.

`ALL TIME` leaves Home. Statistics already shows the same numbers under `LIFETIME`. With no
lawn drawn and a mow logged, the slot shows the link `Draw your lawn to unlock sq ft`.

### Pre-emergent card

Replaces the season row's `set`, `ask` and `open` states. Shows from Dec 1 (for next year's window)
until the row's end today (`openRowEndsAt`), while no pre-emergent opens that season. The `noZone`
row stays a row, with its text and dates. Zones 11 and up show nothing.

- Before the window: `Pre-emergent window`, `65 days` (`cardDisplay` and `cardDisplayUnit`; `1 day`),
  and on the right `Zone 8a` over `Opens Mar 1`. Under it a track 8 tall from Dec 1 to the close date
  (from Dec 1, in proportion): `ink` up to today, `primary` for the window, `track` between. Labels
  `Dec 1` and `Mar 1 - 25` (`Feb 22 - Mar 18` across months).
- Window open: `Open now` in place of the days, `Closes Mar 25` on the right. Past the close date:
  `Closed Mar 25`. The card opens the Mow tab.
- Reminder: `Remind me` (text, `primary`) when `chooseSeasonRow` would ask today; `Reminder set` in
  `textSecondary` when granted. Same once-a-year budget.
- It is a calendar estimate. Never say soil temperature.

### Grass growth card

Same data, gates and strings as `grass-growth.md`; new layout.

- Due date known: `Next mow`, the weekday or date (`cardWord`; `Today`, `Due now`), `Your usual` over
  `4.8 growing days` on the right, and the curve: cumulative growing days since the last mow, 112 tall.
  Solid `primary` to today, open dot on today, dotted forecast, filled dot where it meets the dashed
  line (the usual). Labels `Last mow` and the due day. The model gains the daily series; the
  math does not change.
- Dormant: `Grass growth`, `Dormant` (`cardWordSmall`), `26.0 growing days since Sep 25` under it.
  No curve.
- Learning, loading, no weather, no grass type: today's strings in the new card. The info button stays.

### Season card

Mar 1 to Nov 30, from the first mow of the year. `deepGreen` ground. `2027 season`, `14 mows`, hours on
the right, then one bar per mow, oldest first, 96 tall, slanted 11 degrees, height by duration (at
least 20 percent). Mows only. The latest bar is `seasonBarLatest`. Past 24 mows, show the latest 24
and label it `Last 24 mows`. Opens Statistics.

### Last session card

124 tall: `LawnArt` on `deepGreen` at the left (132 wide; dropped with no lawn), then `Last leaf
cleanup` / `Last mow` / `Last pre-emergent`, duration (`cardWordSmall`), `Dec 6 - 2,503 sq ft`. Opens Mow detail.

## Accessibility

- Text on a picture must pass 4.5:1 over a white photo. Test the scrim against pure white;
  if a line fails, start the scrim higher or deepen it. The opacities above are the mockup's.
- Status bar text is light over a hero and dark once the hero has scrolled past it.
- Each hero reads as one element with the same content as today's label; its button is separate.
- The curve and the bars are decorative; their numbers are in the text.

## Build, in three PRs

Each is a RISKY UI CHANGE: flag it for Kent's phone. All three should be merged by Friday
2027-01-08, so the Saturday 2027-01-09 build leaves one more weekly build before the freeze.

1. **Type and cards.** `DisplayText`, the font load, tokens, the four cards, `ALL TIME` off Home.
   `expo-font` already ships inside `expo`; adding it as a direct dependency should not be a native
   change. Confirm that, and say which in the PR.
2. **Photo and plain heroes.** All three heroes with the photo and plain pictures, buttons moved.
3. **The map.** The map picture and its fallback. If it stutters on the phone, ship v1 without this
   PR: Lawn Art on `deepGreen` stands in.

Not in this work: Log, Lawn, Profile, Mow, and the share cards. They stay as they are for v1.

## iPhone widgets (after submission)

Approved in the same decision, first in line after the 2027-01-26 submission. The app has none
today. Home Screen: streak (small), next mow (small), season (medium). Lock Screen: streak
(circular), next mow (rectangular), and a Live Activity with the running mow's clock and `Pause`.
See the last two mockup frames.

- `expo-widgets` in the Expo SDK covers all three. It needs a widget extension, an App Group and a
  new native build, which is why it waits for the freeze to end. Its widgets draw with SwiftUI
  components only, so check early whether our font, the curve and the bars can be drawn there, or
  must be written as images by the app.
- Its own spec comes first.
