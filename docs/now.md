# Now

The hand-off file between agent sessions. Each session works its own track from the top and
appends to the queues. The weekly digest session reports the queues to Kent, then clears what he
answered. Tracks run in parallel in separate daily sessions; stay inside your track's files.

## App track (files: `src/`, `App.tsx`, `app.json`, `eas.json`, `.github/`)

App track sessions run three times a day (5:41, 13:41, 21:41 Central) as of 2026-12-02, at Kent's
request, to move the redesign faster. One item per run.

UI smoke screenshots: `.github/workflows/smoke.yml` runs `.maestro/smoke.yaml` on an iOS
simulator (GitHub macOS runner) against a development client and demo data, Saturdays 14:47 UTC
after the TestFlight run, and on demand (not on PRs: each failed run emails Kent, D-106). Screenshots are the
`smoke-screenshots` artifact of the run; put them in the digest's Shipped section. The `smoke` EAS
build is reused until a native change, then rebuilt once (one included iOS build: count it below).

TestFlight builds: `.github/workflows/testflight.yml`. Runs Saturdays 13:17 UTC when app files
changed since the last EAS build, or on demand (Actions tab, or
`gh api -X POST repos/cktollette/yardwork/actions/workflows/testflight.yml/dispatches -f ref=main`).
It queues the build and exits; EAS submits to TestFlight itself. Batch native changes before a run.

1. Pre-emergent application + Season Opener. Approved by Kent 2026-12-03. Hard date: in TestFlight
   by mid-February (DFW window is about March 8 to 15, soil near 55 F), so pull it ahead of
   anything above that would make it miss.
   - Core (Track, v1, S): SHIPPED 2026-12-10 (PR 132, see In build 20).
   - Opener part (b), spec section 2: SHIPPED 2026-12-10 (see In build 20).
   - Reminder part (a), spec section 3: SHIPPED 2026-12-10 (see In build 20). Item 1
     is done once Saturday's build carries it; only the device checks remain.
   - Season Opener (Prove, v1, M), Kent's ask: use it to pull people back for the year. Two parts
     only. (a) One local notification when the user's pre-emergent window opens, from a
     grass-type and region date window; the current weather endpoint has no soil temperature, so
     do not promise a soil-temp trigger. (b) Logging the first pre-emergent of the year marks the
     season open: a celebration moment, the streak restarts from there, and a "2027 season open"
     share card. No points, no leaderboard, no new badge system (Badges is v1.5).
   - `expo-notifications` is in (native, D-108: the push entitlement is stripped, local only).
     Saturday's TestFlight build is its first, and the smoke simulator build must be rebuilt once.
   Spec ready 2026-12-09: `docs/design/pre-emergent.md` (D-104). Third job chip with
   product, rate (decimal plus `lb` / `oz` / `fl oz` per 1,000 sq ft) and watered in; the
   opener is derived (first pre-emergent of the calendar year), restarts the current streak,
   and gets a Mow saved variant and a `SEASON OPEN` / `2027` share card; the reminder is one
   local notification from a hardiness zone date table, asked for from the Home season row.
   Suggested split, three PRs: the job, then the opener, then the reminder (the native one).
   Sources: https://neilsperry.com/2026/02/timing-critical-with-pre-emergents/ -
   https://agrilifeextension.tamu.edu/library/landscaping/bermudagrass-home-lawn-management-calendar
2. Local-time weeks for the streak and the chart: SHIPPED 2026-12-11 (D-109, see Merged since
   build 19).
3. Dormant-season streak rule: SHIPPED 2026-12-11 (D-110, see In build 20). Design
   track: `docs/design/home.md` can now spec the dormant pill (shipped copy: `Streak on hold for
   winter`, neutral).
4. Analytics opt-out switch on Profile: SHIPPED 2026-12-11 (D-107, see In build 20).
5. Crash symbolication: SHIPPED 2026-12-12 (D-111, see In build 21). Build 21 uploaded its
   source map: PostHog lists one symbol set (2026-12-12 20:00 UTC, file uploaded, no failure).
   Left to do: the next real `$exception` from build 21 or later should show function names and
   source lines; check it when one arrives (filter `$lib` = `klippa-app`).
6. Smoke screenshots the agents can read: SHIPPED 2026-12-12. After each run the PNGs are
   force-pushed to the `smoke-screenshots` branch (one orphan commit, run id and commit in the
   message; best effort, a failed push never fails the run). Read them with
   `git fetch origin smoke-screenshots`. Same PR: the smoke rebuild guard no longer fails a
   run after a real native change (it refused to rebuild within 7 days of the last smoke build
   even when native files had changed, which would have failed today's run after
   expo-notifications). Today's run rebuilds the smoke app once (one included iOS build).

7. Smoke screenshots without the dev menu button: SHIPPED 2026-12-13. The smoke workflow writes
   `EXDevMenuShowFloatingActionButton` = NO to the simulator's defaults next to the two dev menu
   keys it already sets (the same way, which works: the menu no longer opens at launch). A run
   was dispatched by hand right after the merge so today's digest gets clean frames; read them
   from the `smoke-screenshots` branch.
8. Late wearable activity: SHIPPED 2026-12-13 (D-112, backlog refill, Track, v1, S; see Merged
   since build 21).

9. Photo store off the deprecated APIs (chore #43): SHIPPED 2026-12-13 (see Merged since build
   21). Next refill candidate needs a spec first: the backlog row "Add prompt to take before pic
   and put in HOC before too" (Prove, v1, S); asked of the design track below.

Saturday schedules: on 2026-12-12 neither the TestFlight cron nor the smoke cron fired on
Saturday; both fired about 16 hours late, 2026-12-13 05:12 and 05:44 UTC. The late TestFlight run
queued build 22 at `d4fe37e` (build 21 plus late wearable activity; its `build:list` step failed,
so it built without comparing commits); the late smoke run failed, the hand run at 11:43 passed. Both were dispatched by hand (builds 20 and 21, smoke run green).
On 2026-12-19 both fired about 4 hours late (TestFlight 17:36, smoke 18:51 UTC), both green:
TestFlight queued build 23 at `6aa7ba7` (its `build:list` step again returned nothing, so it
built without comparing commits; right this time, app files had changed), and the smoke
screenshots are on the `smoke-screenshots` branch (run 50526041712). Keep checking Saturdays.
Likely cause of the empty `build:list` (2026-12-29): it ran before `npm ci`, and eas-cli needs the
dependencies to read the project. `env:list` failed the same way and works now that `npm ci` runs
first. Confirm in the 2027-01-02 log that the change gate names a commit.

10. Before you mow card: SHIPPED 2026-12-14 (D-113, backlog row "Add prompt to take before pic
   and put in HOC before too", Prove, v1, S; see Merged since build 21). RISKY UI CHANGE: flag
   it first in the digest. Next refill comes from the Notion backlog.

11. Grass growth (mow timing from temperature): SHIPPED 2026-12-15 (D-114, D-115; backlog row
   "Cadence recommendations (GDD)", Guide, v1, L; see Merged since build 21). Built in three
   PRs: the daily temperature service, the pure model, then the Home card with the cache, the
   first Open-Meteo call, and the privacy and "Your data" text from the spec. Paid Open-Meteo
   plan needed before an App Store launch (its free tier is non-commercial); that goes to Kent
   with the price when launch is near. Choices where the spec is silent (D-116, folded into
   `grass-growth.md` 2026-12-17): a last mow older than the 92 days of weather (opening Home in
   spring before the first mow) counts from the oldest day there is, with the header `counting
   since Sep 14`; the fetch reaches back at least 6 days so the dormant line works with one
   mow; a forecast that stops short of 15 days without reaching the usual shows no due line;
   cached values after a failed fetch with no due line read `Updated Dec 14`; the card and the
   fetch need a logged mow and a classed grass type, so no request is sent for a card that
   cannot use it. A day missing inside a good response keeps `Could not load the weather.`
   with `Try again` (design track decision, in the spec).

12. Smart checklists: SHIPPED 2026-12-16 (D-117, D-118; backlog row "Smart checklists
   (recurring + conditional)", Guide, v1, M; see Merged since build 21). D-118 is folded into
   `smart-checklists.md`.

13. Checklist reads a fresh log: SHIPPED 2026-12-16 (follow-up to item 12, no backlog row).
   The checklist now reads the log itself when a mow starts instead of using the Mow tab's
   copy, which reloads on focus and could miss a mow saved moments before Start (and its
   blade or oil check). Left as is: the height of cut seed still uses the tab's copy (only
   matters if Start is tapped before the focus reload lands, and the user sees the value).
   Refill check 2026-12-16: nothing left in the v1 backlog is buildable without Kent. The
   rest needs a backend (Community rows, Auth), restructures stored photos (Multiple
   before/after photos), needs a Spotify account and credentials (Spotify listening stats),
   or turns on fertilizer logging, which D-117 kept out (Treatment calendar). Tasks on Mow is
   proposed as a cut below. The Monthly Yard Report is the next build on Kent's yes.

14. Season opener only January to June: SHIPPED 2026-12-22 (D-119; Kent's yes to the
   2026-12-20 digest, follow-up to the season opener, no backlog row). See In build 24.

15. Monthly Yard Report: SHIPPED 2026-12-23 (D-120, D-121; backlog row "Monthly Yard Report",
   Guide, v1, M; see In build 24). The first real report lands Jan 1 only for someone
   with 2+ mows in December; for most users the first one is early April.
   Refill check 2026-12-23: the rest of the v1 backlog still needs a backend, a stored-photo
   restructure, Spotify credentials, or fertilizer logging (see item 13). Nothing buildable
   without Kent; the app track takes chores and device findings until he answers.

LAUNCH AND AFTER (Kent, 2026-12-23, D-122). v1 is done without community and launches free on the
App Store. Then v1.5 (sharing), then v2 (community, no user-count gate), then Pro. Target
submission: Tuesday 2027-01-26 (date confirmed by Kent 2026-12-26; he
presses submit himself). Release candidate: the Saturday 2027-01-23 build. From 2027-01-16 until submission,
`main` takes only launch fixes; v1.5 work waits on branches. Work items 16 to 19 first, one per run.

16. Launch blocker, map credit: SHIPPED 2026-12-23 (see In build 24). RISKY UI CHANGE:
   Kent checks it on his phone.
17. Launch blocker, iPhone only: SHIPPED 2026-12-24 (`ios.supportsTablet` is false; native, rides
   the next Saturday build, which is a full native build anyway).
18. Launch blocker, weather and privacy. (a) Move Open-Meteo to its commercial endpoint
   (`customer-api.open-meteo.com` with an `apikey`); the free endpoint for development was dropped by D-134. (b) and (c) SHIPPED 2026-12-24: Profile now
   has `Privacy policy` beside `What we collect`, and a credit line under them, `Weather data
   by Open-Meteo.com (CC BY 4.0) and OpenWeather.`, each name linking to its site. (a) was
   SHIPPED 2026-12-28 with the key in the app (PR 202), which would have put it in every
   install; replaced 2026-12-29 before any build carried it (builds stop at 24, `7fe1c85`,
   2026-12-26). The app now asks `https://getklippa.com/api/weather/daily`
   (`functions/api/weather/daily.js`, D-134), which holds the key. Kent's Cloudflare and Expo
   steps are done and the live route passed, 2026-12-29. OPEN only for the phone: the Grass growth
   card and the Yard Report must load in the 2027-01-02 build. The TestFlight workflow refuses to
   build if the old Expo variable comes back or the live route fails. It passed those checks on
   a GitHub runner on 2026-12-29 (`check_only`, no build).
   Found on the first live check: the paid host has no temperatures before 2026-11-05 (55 days
   back; rain from 2026-11-06), at four US cities and London alike, while the free host had all 92 days
   for the same point. The app copes: a last mow older than that counts from the first day there
   is, and Your usual uses only the mows it has weather for. Ask Open-Meteo support whether that is
   a limit of the plan. Kent said
   yes to asking them, 2026-12-29.
   Follow-up reviewed 2027-01-01 (D-140): `EXPO_PUBLIC_OPENWEATHER_API_KEY` (weather at mow
   save) stays in the app for v1. It is a free-plan key, so a leak costs weather stamps, not
   money; moving it needs a new `functions/` route (the other track) and a new rate limiting
   rule on the getklippa.com zone, which is Kent's Cloudflare account, in the two weeks before
   the freeze. Revisit with the Community build, or at once if the key is abused (stamps stop
   arriving): then Open-Meteo's `current` block through our own route replaces OpenWeather.
19. Launch prep, the listing (text in `docs/launch/app-store.md`): name, subtitle, description
   (it must mention Apple Health, Apple 2.5.1), keywords, support URL, review notes (no login, how
   to log a mow indoors, why Health and location are asked for), and iPhone screenshots at a
   size App Store Connect accepts, from the smoke run. Check the privacy label against what
   the app sends, including the rounded coordinate to the weather services. SHIPPED 2026-12-24:
   the text is in `docs/launch/app-store.md`, ready to paste. The smoke run of 2026-12-26
   (at `7fe1c85`) captured at 1320 x 2868 on an iPhone 16 Pro Max, the 6.9-inch size App Store
   Connect requires; take them from the `smoke-screenshots` branch. The label question is
   under Needs your call.
20. v1.5 "Show off your lawn", in this order: Share card 9:16 Stories layout (S), Camera overlay
   for consistent photos (M), Lawn Album (M), Pattern planner (L, prototype first). All on
   device, no backend. Each needs a short spec from the design track. Start after 16 to 19.
   Spec ready 2026-12-24 for the first one: `docs/design/share-stories.md` (D-123), one PR (S).
   Spec ready 2026-12-25 for the second: `docs/design/camera-overlay.md` (D-124), one PR (M).
   NATIVE CHANGE (`expo-camera` plugin): batch with the next native build.
   Share card Stories layout SHIPPED 2026-12-25 (see In build 24). Camera overlay
   SHIPPED 2026-12-26 (`docs/design/camera-overlay.md`, D-124; see In build 24).
   Next: Lawn Album. Spec ready 2026-12-29: `docs/design/lawn-album.md` (D-135), one PR (M), no
   native change (FlatList, SectionList, PanResponder), so it does not wait for a native build.
   Split in two to fit a run each. Part 1 SHIPPED 2026-12-30: the photo list, the Album card on
   Lawn, the Album grid and the Viewer (spec sections 1 to 4, without the Compare card and the
   Viewer's Compare capsule). Part 2 SHIPPED 2026-12-31: Compare (section 5), the Compare card
   and the Viewer's capsule. The Lawn Album is done; next in item 20 is the Pattern planner.
   Pattern planner spec ready 2026-12-31: `docs/design/pattern-planner.md` (D-139), two PRs.
   PR 1, the prototype, SHIPPED 2026-12-31: `patternPasses` and LawnArt's `pattern` prop,
   `suggestHeading`, the `NEXT MOW` card on Lawn and the `PatternPlanner` screen with the
   `@yardwork/pattern_plan` key. No mow field yet, so the card has no last heading. PR 2 (the
   `Mow.pattern` field and migration, the Save mow and Mow edit row, the plan advancing, Mow
   detail and the share card) is HELD until one digest cycle passes with no objection to the
   prototype's look (spec section 10): earliest start after the 2027-01-03 digest. No native
   change in either.
   Flag the Compare drag for Kent's device check in the digest. Design track note: the
   camera added one color token, `cameraControlEdge` (white at 60 percent, the unchosen Ghost
   pill's edge), because no token had that value; the caption reuses `onPhotoSecondary` and
   the white controls `textOnColor`. Fold that into the spec, or split them if you prefer.
21. iOS 27 SDK. From April 2027 Apple refuses uploads not built with it
   (https://developer.apple.com/ios/submit/), so no update could ship. Plan the Expo upgrade or
   the scene support setting plus an Xcode 27 image for February, after v1 is submitted.
22. v2 Community. Build starts once v1 is submitted, behind a switch that is off in store
   builds; ships when it is ready or there is momentum to use (Kent). Order: accounts and
   Supabase, following, the feed of mow cards, reactions. Before it ships: filtering, reporting
   and blocking (Apple 1.2), in-app account deletion (5.1.1(v)), and a new privacy policy and label.
   Supabase is free to build on; its free tier pauses after a week idle, and Pro ($25 a month)
   plus the weather plan ($29) is over the $50 limit, so Pro needs Kent's yes.
   Spec ready 2026-12-30: `docs/design/community.md` (D-136). Its section 11 lists what needs Kent
   before the build runs (Supabase project, Sign in with Apple keys, Pro spend, policy); batch those
   into the digest when the build starts, not before. Suggested split: (1) service interface, fake,
   switch and the Log segment with signed-out and empty states; (2) Sign in with Apple and the join
   sheet (native, batch with a native build); (3) posts and the Save mow switch with the retry
   queue; (4) feed, profiles, Find people; (5) reactions; (6) report, block, Community settings,
   delete account. Nothing ships until 6 is in.

23. First-run flow: SHIPPED 2026-12-27 (see Merged since build 24). Was: (Track, v1, M). Approved by Kent 2026-12-26 for v1: must merge before the
   2027-01-16 freeze, so it goes ahead of the Lawn Album as soon as its spec is ready. Today a
   new user gets a system alert (`Welcome to Klippa`, on the Mow tab only) and then empty
   screens, and in late January the grass is dormant, so there is no mow to log. Flow: one
   question by tap (what they want from their lawn), hardiness zone, grass type, trace the lawn,
   ending on a result that needs no mow: their square footage and their pre-emergent window. Every
   step can be skipped; an existing user never sees it. Replaces the alert. Count `lawn_traced`
   (no size, no location) so the drop-off is visible. No Pro offer in it (D-125 is for later).
   RISKY UI CHANGE: Kent checks it on his phone.
   Spec ready 2026-12-26: `docs/design/first-run.md` (D-129), one PR (M), no native change.
   Day 2 (Kent's list of 19 rules, 2026-12-26): the last screen offers two things that already
   exist, both optional: `Log your last mow` (the Log a past mow form), so the grass growth card has
   something to count from, and the pre-emergent reminder. No new notification for day 2.
24. Rating ask: SHIPPED 2026-12-27 (see Merged since build 24). Was: (Prove, v1, S; same list). Apple's own prompt through `expo-store-review`, once, on
   Mow saved after the third saved mow, never on first launch, after an error, or over the share
   sheet. NATIVE CHANGE: batch it, and merge before the 2027-01-16 freeze or leave it for the
   first update; item 23 comes first. The prompt does not show in TestFlight, so say that
   it was not seen on a phone.
25. Paywall test (Kent, 2026-12-26, D-130). Part of the Pro build, not before launch: half of new
    installs get a hard paywall with the trial, half the free app with the Pro offer.

26. Bold Home (Prove, v1, L). Approved by Kent 2026-12-27 (D-131), before the 2027-01-16 freeze.
   Goes right after item 24 and ahead of the Lawn Album. Spec ready: `docs/design/bold-home.md`,
   three PRs: type and cards, photo and plain heroes, the map. The font is in `assets/fonts`.
   All three merged by Friday 2027-01-08, so Kent can check the 2027-01-09 build on a phone and there
   is one more weekly build before the freeze. The map PR is the one to drop if it stutters.
   RISKY UI CHANGE. Listing screenshots and `site/shot-*.png` need a refresh after it.
   Progress: PR 1 split to fit a run each. 1a SHIPPED 2026-12-27 (font, `DisplayText`, tokens,
   Home card style, Season card, Yard Report card restyle, `ALL TIME` off Home). 1b SHIPPED
   2026-12-27 (the Pre-emergent card). 1c SHIPPED 2026-12-28 (Grass growth card: `Next mow`, the
   day, your usual and the curve; `Dormant`; other states keep their strings; `2+ weeks` when the
   15-day forecast never reaches the usual). PR 2 split too: 2a SHIPPED 2026-12-28 (Session hero
   and Lawn hero, no title bar, wordmark in the hero, status bar light over it; the map slot shows
   plain until PR 3). 2b SHIPPED 2026-12-29 (Season hero in place of the recap row when the
   recap is on offer and nothing is logged this week; Last session card under it). PR 3 SHIPPED
   2026-12-29 (the map: Mapbox satellite with the zones outlined in every hero when there is no
   photo; LawnArt on plain while it loads or offline). Item 26 is built; only Kent's phone check
   remains. If the map stutters on the phone, drop it by passing no `map` to `HeroPicture`.
27. iPhone widgets (Prove, v1.5, L). Approved by Kent 2026-12-27 (D-131). First after the 2027-01-26
   submission. Needs its own spec from the design track first; the start is at the end of
   `docs/design/bold-home.md`. NATIVE CHANGE (widget extension and App Group).
28. First-run result answers the goal: SHIPPED 2026-12-30 (see Merged since build 24).
   Was: (Track, v1, S). Kent said yes 2026-12-28 (from a competitor onboarding post). Build
   right after item 26, merged before the 2027-01-16 freeze; it must not push back item 26's
   2027-01-08 date. No native change. The result screen's header (today
   `Your lawn is set up` / `You're set up`) answers the goal picked on the first step, from the
   person's own data (D-129 result, `src/firstRun/result.ts`):
   - `Get ahead of weeds`, zone set: `Your pre-emergent window opens Feb 22` (their zone's date,
     next year's once this year's has closed; `Your pre-emergent window is open` inside it). The
     window card already leads for this goal.
   - `See my numbers`, lawn traced: `6,200 sq ft, ready to track`.
   - `Mow on a steady schedule` and `Keep the lawn healthy`: `Log your last mow to start the clock`,
     and `Log your last mow` becomes the filled button (it feeds the Grass growth card's count).
     Never claim a mowing height: the app has no height data.
   - No goal, or the goal's data missing (no zone, no lawn, zone 11+): today's header.
   Count nothing new (`first_run_finished` already carries the goal). Copy ASCII, no claims we
   cannot back.
29. Pre-emergent page drift test: SHIPPED 2026-12-30 (`src/reminder/preEmergentPage.test.ts`;
   also checks every zone 3b to 10b is listed, 1a/2a and 1b/2b, the leap-year note and zone 11).
   Was: (chore, S, no native change). `site/pre-emergent-north-texas.html`
   prints every zone's window from `src/reminder/window.ts` (2027 dates, plus a leap-year note for
   8b). Add one Jest test that reads the page's table rows and checks each against
   `preEmergentWindow(zone, 2027)`, so a change to the window table fails CI until the page matches.
30. Add points mid-edge on a traced lawn: SHIPPED 2026-12-31 (backlog refill, row "Mid-edge
   vertex insertion", Track, v1.5, S, D-137; see Merged since build 24). No native change.
31. Calories on a mow: SHIPPED 2026-12-31 (backlog refill, row "Calories per mow" (Kent), D-138;
   see Merged since build 24). The row "Card-level activity/calorie element" stays open; it is
   under Proposed cuts. No native change.
   Average calories per mow on Stats is not built: a derived stat would need its own gate and
   unlock hint, so it waits for a spec.
32. Badges and the monthly challenge (backlog row "Badges & achievements", v1.5, M; the monthly
   challenge added by Kent 2027-01-01, see Needs your call answers). AFTER LAUNCH: start after
   the January 26 submission, nothing in v1. Spec ready 2027-01-01: `docs/design/badges.md`
   (D-141). Two PRs (M each), no native change. PR 1: `deriveBadges`, `BadgeMedallion`, the
   Stats `BADGES` card, the `Badges` screen and the Mow saved row. PR 2: the monthly challenge
   (goal table, counted days with the growth and rain pause, Ease, the `@yardwork/challenge`
   key and its freeze). PR 2 must reach TestFlight before April 1.

Chore #74 (first mow sheet digits ride high, seen on a phone in September): redesign phase 2
(#101, in builds 18 and later) rebuilt the sheet with the digit in a centered flex badge, the
issue's second candidate fix. Not fixed blind again. Digest: ask Kent to look at the 1, 2, 3
badges on `Your first mow` (shown once; reinstalling shows it again) and close #74 if they sit
centered. Shown 2026-12-20.

Latest TestFlight build: 1.0.0 (19), run 2026-12-06 at `e906a80` (phases 1 to 4, leaf cleanup,
analytics, new icon, tab bar blur). Build 18 was Saturday's scheduled run at `f62393b`. Both are
confirmed on Kent's phone by the digest session on 2026-12-07: PostHog shows events from builds
18 and 19 (`Application Opened` 8, `$screen` 23, `mow_saved` 1, one install, no `$ip` or
`$geoip_*` on any event, no `$exception`). The PostHog check asked for below is done; person
profiles were not checked by the digest session; the app track run of 2026-12-07 found
`$process_person_profile: false` on every event and no person profile from those builds (a
narrow search, not proof). The project also receives another product's web events, so always
filter on `$lib` = `klippa-app`.

Merged since build 24:

- App Review fixes (v1 launch prep, 2027-01-01). The app read Apple Health but never said so on
  any screen, a known 2.5.1 rejection. Now the Mow tab hint and `Your first mow` read `Keep your
  phone or watch on you so Apple Health can count your steps.`, Mow detail says `Activity from
  Apple Health` under the stats when a number came from it, and Profile has one line on it above
  the weather credit. The location permission text now also names local weather. The smoke flow no
  longer looks for `ALL TIME` on Home (gone since D-131, so the next run would have failed) and
  also captures Home's lower cards (`01b`) and the share sheet (`03b`). Check: the longer hint wraps
  cleanly under Start on a small phone. Types and unit tests only.

- Pattern planner, the prototype (D-139, item 20). RISKY UI CHANGE, look at it first: the Lawn
  tab has a `NEXT MOW` card under the album with your lawn drawn in the planned pattern
  (`Stripes - N-S` at first). It opens `Pattern`: your lawn big, a `N` tag for north, Stripes /
  Checkerboard / Diamonds, four directions with `Suggested` under one, and `Use for my next
  mow`. Nothing is logged on a mow yet; that is the next PR, held until you have seen this.
  Check: do checkerboard and diamonds read as a mowed lawn and not as plaid, on your lawn, on
  the small card as well as the big preview? Does the `N` tag read as north, not as a button?
  Does the direction chip row (`NE-SW` is the widest) hold at larger text sizes? Reply in the
  digest if the look is wrong. The smoke run now takes `04b` to `04d`, one screenshot per kind
  (first on the Saturday run); otherwise unit tests only.

- Calories on a mow (item 31, D-138). Mow detail's second stat row now reads steps, miles,
  `cal`, bags: the active calories Apple Health recorded during the session. The app has
  stored them since schema v14 but never showed them. A mow with no calorie reading shows no
  cell. Check: on a mow logged with an Apple Watch, the number matches Fitness's active
  calories for that window, and four cells fit on one line. Unit tests only.

- Add points mid-edge on a traced lawn (item 30, D-137). RISKY UI CHANGE, gestures: open a lawn,
  `Edit`, then `Edit points`. A small white dot now sits at the middle of every edge; drag one
  and a new point comes out of it, so a curved bed edge no longer means redrawing the lawn. A
  tap on the dot adds nothing. Check: dragging a dot adds and moves the point in one motion,
  on a short edge the corner point still wins the touch (not the dot), the map does not pan
  while you drag, and a two-finger touch does nothing odd. Unit tests only.

- Lawn Album, part 2: Compare (D-135, item 20). RISKY UI CHANGE, look at it first (gestures have
  only broken on a phone before): the album opens with a `FIRST AND LATEST` card and a `Compare`
  button; the viewer has a green `Compare` capsule. Compare lays the newer photo over the older one
  in one 4:3 box with a white divider you drag; `98 days apart` on top, dates in the corners, and
  two date pills that open a strip to swap either photo. Check: the drag tracks the finger without
  lag, a drag never closes the screen, the corner dates read over bright turf. Unit tests only.
- Lawn Album, part 1 (D-135, item 20). RISKY UI CHANGE, check on a phone: the Lawn tab has a
  `LAWN ALBUM` card under the lawn card with your newest photos (`+N` on the fourth tile when
  there are more), or a line on how photos get there. It opens a grid of every Before and After
  photo by month (`Leaves` and `Pre-emergent` tags on those jobs' photos). A tile opens a dark
  full-screen viewer: swipe between photos, `Open mow` opens that session. Compare comes next.
  Check: the viewer's swipe does not swallow the close tap, photos are not cropped, the grid
  scrolls smoothly with many photos. Unit tests only.
- First-run result answers the goal (item 28). The last first-run screen's header now follows
  the goal picked on step one: `Get ahead of weeds` with a zone reads `Your pre-emergent window
  opens Feb 22` (or `... is open`), `See my numbers` with a lawn traced reads `6,200 sq ft, ready
  to track`, and the schedule and healthy goals read `Log your last mow to start the clock` with
  `Log your last mow` as the filled button. No goal, or its data missing: the old header. Check:
  on a fresh install (delete and reinstall), pick each goal. Unit tests only.
- Bold Home, part 3: the map (D-131, item 26). RISKY UI CHANGE, check on a phone: with no After
  photo, every Home hero now shows a live Mapbox satellite map with your traced zones outlined in
  white (a session shows only the zones it covered), every gesture off. Until the map loads, or
  offline, the plain green band with the lawn drawing stands in. A Session hero with a map is the
  full 452 tall (it was 200 plain). Check: no stutter while Home scrolls, the map frames the lawn
  under the wordmark, the Mapbox logo and the (i) button show at the top under the wordmark and
  the (i) opens Mapbox's attribution sheet while a tap anywhere lower opens Mow detail. Known gap:
  VoiceOver cannot reach the (i) on Home (it can on the Lawn tab). Unit tests only.
- Bold Home, part 2b (D-131, item 26). RISKY UI CHANGE, check on a phone: from December to
  February, with no session logged this week, the top of Home is the Season hero: the newest
  After photo of a mow this season (or the plain band with the lawn art), `Your 2026 season`,
  `14 mows` in the slanted face, hours, sq ft and the longest streak, and a white
  `See your season` button that opens the recap card. Under it `Start mow`, `Log a past mow`,
  and a Last session card (lawn art at the left, `Last mow`, the duration, `Dec 6 - 2,503 sq ft`)
  that opens the mow. The old `Your 2026 season` row is gone. Check: the bottom text reads on a
  bright photo, nothing overlaps the lawn art on the plain band. Unit tests only.
- Bold Home, part 2a (D-131, item 26). RISKIEST UI CHANGE so far, look at it first: Home has no
  title bar now. The top is a picture edge to edge under the status bar with the white wordmark:
  the last session's After photo (452 tall) or a plain dark green band (200 tall). Under it, on
  white: `Mowed yesterday` / `Mowed Thu` / `Last mow - Dec 6`, the duration in the slanted face,
  the streak ring (bigger), a status line only when the week is not done, up to three stats
  (sq ft, height, bags, steps) and the filled button. `Log a past mow` sits under it. Before any
  session: `Your lawn` and its size over the lawn art, or `Your season` / `0 mows` and
  `Draw your lawn`. Check: the status bar text is white over the picture and dark once scrolled
  past it, the wordmark clears the notch, a photo fills without stretching. Unit tests only.
- Weather through Klippa's own endpoint (item 18a, D-134). The Grass growth card and the Yard Report
  get daily temperatures from `getklippa.com/api/weather/daily`, which asks Open-Meteo's paid host;
  the app holds no Open-Meteo key. Nothing looks different. Check on a phone: the Grass growth
  card loads (not `Could not load the weather.`), and the Yard Report's growth and rain show. Unit
  tests and a production bundle check only (a stand-in key set in the old variable was in the old
  bundle and is not in the new one). Never run on a phone.
- Bold Home, part 1c (D-131, item 26). RISKY UI CHANGE: the Grass growth card's new layout. Once
  your usual is known it reads `Next mow`, the day in the slanted face (`Thursday`, `Today`,
  `Due now`), your usual on the right, and a curve of growing days since the last mow (solid to
  today, dotted forecast, a dot where it meets the dashed usual). The curve is drawn with SVG: check
  it is not clipped and the dots line up. Dormant reads `Dormant` and the count. Learning, loading
  and the links keep today's strings. Types and unit tests only.
- Bold Home, part 1b (D-131, item 26). RISKY UI CHANGE: the Pre-emergent card replaces the
  pre-emergent reminder row. From Dec 1 it shows next year's window: days to go (slanted
  number), the zone and `Opens Mar 1`, a track from Dec 1 to the close date, and `Remind me` (the
  same once-a-year ask, from Jan 1 as before, never in December) or `Reminder set`. In the window it reads `Open now` and opens the Mow
  tab. With a zone set it is on Home today; the season recap row stays under it. The no-zone row
  is unchanged. Types and unit tests only.
- Bold Home, part 1a (D-131, item 26). RISKY UI CHANGE, look at it first: the slanted display
  face (`KlippaDisplay`) now loads at launch; if it failed you would see a heavy system italic
  instead. On Home: `ALL TIME` is gone (Statistics has it under `LIFETIME`; with no lawn the
  `Draw your lawn to unlock sq ft` link stays), the Yard Report card loses its uppercase eyebrow
  (`December report`), cards sit 12 apart. The new Season card (dark green, slanted bars, one per
  mow) shows only Mar 1 to Nov 30, so it is not visible until March. The gap between the hero and
  the buttons also tightens from 16 to 12 (the hero itself changes in part 2). `expo-font` became
  a direct dependency pinned to exactly the version `expo` already shipped (57.0.1, one copy in
  the lockfile), so no native change from it; the Saturday build is a full native build anyway
  (the rating ask). A font load that fails or hangs past 3 s opens on the fallback. Types and
  unit tests only.
- Rating ask (item 24). NATIVE CHANGE: new `expo-store-review` dependency (no plugin, autolinked),
  so the next build must be a full native build (the Saturday build is). Apple's own prompt, once,
  1.5 seconds into Mow saved after the third saved mow (leaf cleanups and pre-emergents do not
  count). Not over the share sheet, not on Done, not after a failed read; skipped then, it stays
  due. Recorded before the request so it is never asked twice. Apple never shows it in
  TestFlight, so nobody will see it before the App Store: verified by types and unit tests only.
  One catch for Kent: TestFlight still records the ask after a third mow, so on his own phone
  (data carried into the App Store install) the prompt will never come. Expected, not a bug.
- First-run flow (D-129, item 23). RISKY UI CHANGE, look at it first: delete Klippa and reinstall
  the TestFlight build to see it (it shows once, only with no logged mow). Up to four skippable
  steps (goal, hardiness zone, grass type, trace the lawn), then a result with the square footage
  and the pre-emergent window, `Log your last mow` and `Go to Klippa`. The `Welcome to Klippa`
  alert on the Mow tab is gone. New events `first_run_finished` and `lawn_traced` (categories
  only). Verified by types and unit tests only, not on a phone. Look at: the zone grid at a small
  width, the 200 ms step 1 advance, lawn drawing and Log a past mow opening ABOVE the full-screen
  flow and coming back to it (a native-stack modal hand-off no test can show), and no swipe down.
  One difference from the spec: after `Log your last mow` is saved, Mow saved's Done lands on the
  Log tab (where that mow is listed), not Home, because Done always returns to Log.

In build 24 (queued by the Saturday cron 2026-12-26 at `7fe1c85`, about 5 hours late; the
TestFlight job reported build number 24, and the smoke run at the same commit passed). Not yet
confirmed on Kent's phone. Everything below down to build 23:

- Camera overlay (D-124). NATIVE CHANGE (new `expo-camera` dependency and plugin; the Saturday
  build is a full native build) and RISKY UI CHANGE, look at it first. Every `Take photo` (the
  Photos card on Save mow and Mow edit, and the Before tile on the Before you mow card) now
  opens Klippa's own camera: back camera at 1x in a 3:4 box, the last lawn photo over it at 35
  percent (an After shot uses this mow's Before), a `Ghost` toggle, then `Retake` / `Use
  photo`. With no earlier photo it shows a first-run caption instead. Choosing from the
  library is unchanged. Nothing new leaves the phone; the photo still goes through the
  PhotoStore re-encode (EXIF stripped). The camera permission string is unchanged; the
  plugin sets no microphone string of its own (another plugin still adds one, as before).
  Verified by types, unit tests, CI, and an independent review (its should-fixes done: a lost
  request if the camera closed early, double shutter taps, a late capture after Close, the
  failure Alert during the modal's dismissal, the viewfinder centering). Never run on a phone,
  and no simulator has a camera. Check on device: take a Before photo, then an After, and see
  the Before ghosted over the viewfinder; check 35 percent reads in bright sun; check the
  saved photo matches the frozen frame; on the smallest phone, check whether the shutter
  covers the caption under the viewfinder.

- Stories share card (D-123). RISKY UI CHANGE, look at it first. The share sheet has `Square`
  and `Story` pills under its title. Story makes a 1080 x 1920 card for an Instagram or
  Facebook Story, with the same fields as the square card; all text sits inside y 250 to 1580,
  clear of Instagram's bars. The sheet remembers the last size picked (one additive key,
  `@yardwork/share-format`). New event `card_shared` (format, kind, photo; categories only).
  The model gained a `kind` field for that event; nothing new is drawn. No native change.
  Verified by types, unit tests, CI, and an independent review. Never run on a phone. Check on
  device: open a share sheet on a small phone, tap Story, and see that `Close` stays on
  screen; then post one Story to Instagram and see that the profile bar and reply field clear
  the wordmark and the footer.

- iPhone only, a privacy policy link, and weather credits (launch blockers 17, 18b, 18c).
  `ios.supportsTablet` is now false, so the next build no longer runs on iPad as an iPad app
  (native setting; the Saturday build is a full native build). Profile shows `Privacy policy`
  beside `What we collect` and, under them, `Weather data by Open-Meteo.com (CC BY 4.0) and
  OpenWeather.` with both names as links. RISKY UI CHANGE: the credit row wraps at 13 pt on a
  small phone. Verified by types, unit tests, CI, and an
  independent review. Never run on a phone. Check on device: open Profile, tap each of the
  four links.

- Map credit on lawn drawing (launch blocker, Mapbox terms). RISKY UI CHANGE, look at it with
  the Yard Report. The Mapbox logo now shows bottom left and the attribution `i` button bottom
  right, both 8 pt above the floating bar (they were hidden). Verified by types, unit tests,
  CI, and an independent review. Never run on a phone, so whether iOS adds the home indicator
  inset on top of the 88 pt is unconfirmed. Check on device: Lawn > draw a zone, see both
  sit just above the bar, clear of it and of every point you tap; tap the `i` and see
  Mapbox's attribution sheet.

- Monthly Yard Report (D-120, D-121). RISKY UI CHANGE, look at it first: the Home card's three
  lines at a small phone's width, and the 8 bar chart (it reuses the 12 bar layout). On the
  1st to the 10th, after a month with 2+ mows, Home shows a `NOVEMBER REPORT` card under the
  buttons (headline `6 mows - every 5 days`, one line, `See your report`, a close button).
  Statistics carries a `November report` row all month. The report screen has five cards:
  MOWS (count, average gap, pace against your usual), LONGEST GAP (days, and the 1/3 rule at
  1.5x your usual), CLIPPINGS (bags after short vs long gaps over 8 weeks, gated), HEIGHT OF
  CUT (biggest drop, `Scalping risk` at a third or more), LAST 8 WEEKS (chart, season so far).
  One local notification, 9 AM on the 1st, set once the month has its second mow and
  notifications are already allowed (the report screen can ask, sharing the pre-emergent
  ask's once-a-year budget). Storage: one additive key, `@yardwork/yard-report-dismissed`.
  While a report exists Home's weather request reaches back 92 days (same service, same
  rounded coordinate). No native change. Verified by types, unit tests, CI, and an independent
  review. Never run on a phone. Check on device: with 2 December mows logged, open Home on
  Jan 1 to 10 (or set the phone's date to Jan 2).

- Season opener only January to June (D-119). A pre-emergent dated July to December (a fall
  Poa annua pass) is now an ordinary pre-emergent: no `SEASON WEEK` on Mow saved, no `Season`
  row or `Season opener` pill, no SEASON OPEN share card, and it no longer restarts the streak.
  The pre-emergent reminder is unchanged in spring. Derived, nothing stored changes. Verified
  by types, unit tests, CI, and an independent review. Never run on a phone. Note: Kent's own
  December test pre-emergents stop showing as the 2026 opener.

In build 23 (queued by the Saturday cron 2026-12-19 at `6aa7ba7`; build 21 plus everything
below). Late wearable activity was already in build 22 (queued 2026-12-13 at `d4fe37e`):

- Smart checklists (D-117). RISKY UI CHANGE, look at it with the Before you mow card. Under
  the photo and height of cut, the Before you mow card can show up to 3 checkable rows (2 on a
  phone shorter than 700 pt): `Raise to 3.5" for this cut` when the grass has grown 1.5 times
  your usual since the last mow, `Mow at 3.5" in this heat` (cool-season grass, 90 F or more
  today), `Expect wet clippings` (0.25 in of rain since yesterday), `Sharpen the mower blade`
  (every 20 mowing hours), `Change the mower oil` (gas mower, every 50). Checking the first two
  sets the height of cut; checked items show on Mow detail as a `Done` row. No rule, no rows.
  The daily Open-Meteo request now also asks for rainfall (privacy policy and "Your data"
  updated, effective December 16, 2026). Storage: timer v4, mow schema v18, weather cache v2,
  all additive. Verified by types, unit tests, CI, and an independent review (its findings
  fixed). Never run on a phone. Check on device: with 20 or more hours of mowing logged,
  start a mow and see `Sharpen the mower blade` on the card; check it and see that it and
  `Pause` still fit above the tab bar on your smallest phone; save, open the mow, see `Done`
  with `Sharpened blade`.

- Grass growth on Home (D-115). RISKY UI CHANGE, look at it with the Before you mow card. A
  `GRASS GROWTH` card under the buttons: growing days since the last mow (a day of ideal
  growing weather for the lawn's grass type counts 1), a bar against the user's usual (the
  median between their last mows, learned after 3 intervals), and when the next mow is due.
  It needs a grass type on the lawn (else a link to set one), and asks Open-Meteo for daily
  highs and lows (coordinate rounded to about half a mile, no key) at most every 6 hours or
  once a new day starts,
  cached on the device; only when the lawn has a grass type. The privacy policy and "Your
  data" page name Open-Meteo in the same PR (effective date December 15, 2026). Verified by
  types, unit tests, CI, and an independent review (its findings fixed). Never run on a phone, and no real Open-Meteo response was fetched from here. Check
  on device: set a grass type on the Lawn tab, open Home, see the card fill in within a few
  seconds; with 4 or more mows a few days apart it shows a due line.

- Before you mow card (D-113). RISKY UI CHANGE, look at it first. While a timed mow runs or is
  paused, the Mow tab shows a card under the clock: `BEFORE YOU MOW` with `Skip`, a camera-only
  Before tile (72 pt, 56 pt on a phone shorter than 700 pt) and the height of cut stepper,
  prefilled from the last mow. The photo is copied into the photo store the moment it is taken,
  so it survives a kill; Save mow opens with that photo in its Before tile and that height of
  cut. `Skip` hides the card for the rest of the mow (also after a relaunch). Discard, Retake,
  Remove, and dismissing an unrecoverable timer delete the staged file. Timer state is now
  envelope v3 (additive, chain-tested from v1). A height of cut cleared on the card stays
  unset on Save mow. A staged photo is never deleted while a save that uses it is running (a
  swipe back mid-save), nor once a saved mow points at it. No native change. Verified by types,
  unit tests, CI, and an independent review (its findings fixed). Never run on a phone. Check on device: on the smallest phone
  you have, start a mow and see that the card and the 112 pt `Pause` fit above the tab bar; take
  a Before photo and confirm the camera returns to a running timer; set the height of cut,
  Pause, Finish, and see both on Save mow; start another mow, take a photo, force-quit, reopen:
  the photo is still on the card.

- Photo store on the current Expo APIs (chore #43). NO UI CHANGE. Saving a mow photo still
  downscales it to 1600 px, re-encodes it as JPEG 0.7 (EXIF and GPS stripped), and moves it into
  the app's `mow-photos/` folder; deleting a photo is still a no-op when the file is already
  gone. Only the calls changed (expo-file-system `File` / `Directory` instead of the legacy
  module, and the image manipulator's context API instead of `manipulateAsync`), so the next
  SDK upgrade cannot break photos. No native change. Verified by types, unit tests, CI, and an
  independent review. Never run on a phone. Check on device: add a Before and an After photo
  to a mow, save, reopen it, then delete the mow.
- Late wearable activity. NO UI CHANGE (a Mow detail's Steps and Miles fill in later than they
  used to). Steps and distance from an Apple Watch often reach Health hours after a mow, after
  the save-time reads (save, +2 min, +5 min) have given up. Now, at launch and whenever the app
  comes back to the foreground (at most every 15 minutes), mows that ended between 30 minutes
  and 7 days ago, ran at least 60 seconds, and still have no steps are read again, newest first,
  up to 10, and filled in (D-112). It never shows the Health permission sheet (it reads only
  when the user was already asked), never replaces steps a mow already has (the save-time reads
  now follow the same rule), and stores nothing new. Verified by types, unit tests, CI, and an independent
  review. Never run on a phone. Check on device: log a mow with the watch on, force-quit right
  after Save, reopen an hour later: Mow detail shows steps and miles.

In build 21 (queued by hand 2026-12-12 at `7d0a302`; build 20 plus this):

- Crash symbolication (D-111). NO UI CHANGE, nothing to look at on the phone. Production EAS
  builds now upload their Hermes source map to PostHog during the Xcode bundle phase
  (`posthog-react-native/expo` plugin and the `hog` CLI, both devDependencies, no runtime SDK),
  and each crash report frame carries the bundle's chunk id so PostHog can match it to that map.
  The plugin is added only for the `production` profile with both `HOG_` variables present, so
  local, preview, development, and smoke builds are unchanged; `skipOnConflict` is on. The
  chunk id is a build hash, not user data, so the privacy label does not change. Verified by
  types, unit tests, CI, a local `expo prebuild` with the variables set (the bundle phase is
  wrapped, the Debug path still skips bundling), a local `expo export` (the chunk id is in the
  Hermes bundle and matches the map's `debugId`), and an independent review. Build 21's upload
  reached PostHog (one symbol set). Whether build 21 itself finished on EAS is not visible from
  here: say so in the digest, and if build 21 is missing from TestFlight, build 20 is the one
  to test.

In build 20 (queued by hand 2026-12-12 at `7c60299`, because neither Saturday schedule had fired
by 19:40 UTC; not yet confirmed on Kent's phone):

- Pre-emergent as a third job (D-104, spec section 1; the season opener and the reminder come
  next). RISKY UI CHANGE for the Save mow and Mow edit forms. Save mow and Mow edit have a third
  job chip, `Pre-emergent`, after `Mow` and `Leaf cleanup`. It swaps height of cut, bags, and
  tools for `Product` (`Name on the bag`), `Rate` (a decimal with `lb` / `oz` / `fl oz` chips and
  `per 1,000 sq ft`; `lb` by default), and `Watered in` (`Yes` / `No`, unanswered at first, tap
  again to clear); all optional. A rate that is not a positive number up to 99 with at most 3
  decimals shows `Enter a rate like 0.37` and greys out Save until fixed or cleared (not while
  `0.` is still being typed). It counts toward the streak, hours, miles, and the chart, never
  as a mow: out of the mow count, cadence, area mowed, pace, best pace, average HOC, most-used
  tool, and the Season Recap. Pre-emergent saved / Share pre-emergent; Mow detail reads
  `PRE-EMERGENT TIME` with Product, Rate (`0.37 oz / 1,000 sq ft`), and Watered in rows; the Log
  card says `PRE-EMERGENT` with product, rate, and `Watered in` pills, and the month heading
  counts `1 pre-emergent` on its own; Home reads `LAST PRE-EMERGENT`, and a week with only a
  pre-emergent reads `Pre-emergent down this week` (new copy, not in the spec). The share card
  shows `PRE-EMERGENT` over the sq ft (or `PRE-EMERGENT TIME` over the time with no lawn) and
  the product and rate in the footer. Mow edit confirms a job change that drops stored fields:
  `Change job?` when leaving a pre-emergent with details, and `Change to pre-emergent?` when a
  mow's HOC and tools or a bag count would go. Analytics sends `job: pre_emergent` and nothing
  of the product, rate, or watered in. Storage v17, additive. Verified by types, 1423 unit tests,
  CI, and an independent review (its should-fixes done before merge: the rate line flashing
  while typing `0.37`, and an over-precise stored rate blocking edits). Never run on a phone.
- Weather coordinate rounded to 2 decimals (about 1 km) before it goes to OpenWeather (issue 94).
  NO UI CHANGE. The weather stamp is the same; a house-level point no longer leaves the phone.
  Site track: the privacy policy's Weather section can now say an approximate location (about
  1 km) instead of the center of the traced lawn. Verified by types, unit tests, CI, and an
  independent review.
- Usage data switch (D-107). RISKY UI CHANGE for Profile (a native Switch in the feedback card,
  now `SettingsCard`). `Share anonymous usage data` / `Usage events and crash reports. Never
  sold.`, on by default, and a `What we collect` link to trust.html under the card. Off: nothing
  more is queued or sent (crash reports included), the unsent queue and the install ID are
  deleted, and the next launch starts no analytics at all; back on queues from the next event
  under a new ID. Never reported itself. An unreadable setting fails closed; a failed save flips
  back with `Could not save setting`. Privacy policy and trust page say how to stop (effective
  date December 11, 2026). Verified by types, unit tests, CI, and an independent review. Never
  run on a phone.
- Dormant-season streak rule (D-110). RISKY UI CHANGE for the Home pill (copy only). Weeks whose
  Thursday falls in Dec through Mar are dormant: an empty one neither counts nor breaks a
  streak, so a November streak waits out the winter and keeps going in April (the first April
  week is the usual grace week). A February pre-emergent still restarts the streak at 1, which
  then holds through March. A winter leaf cleanup or mow still adds its week. Longest
  streaks bridge winter the same way, so some longest streaks grow on ship day (say so in the
  digest). In a dormant week Home's at-risk pill reads `Streak on hold for winter` instead of
  `Mow to keep your streak`. Verified by types, unit tests, CI, and an independent review. Never
  run on a phone.
- Local-time weeks (D-109). Weeks for the streak, the ring, the Home pill, and the Statistics
  chart now start at local Monday 00:00 instead of Monday 00:00 UTC (Sunday 6 or 7 pm in
  Texas), so a Sunday evening mow counts in the week it was mowed. SAY IN THE DIGEST: an existing
  streak can change by a week on the day this ships, either way (a Saturday plus Sunday evening
  pair used to count as two weeks). Chart labels are local Mondays. Verified by types, 1507 unit
  tests (pinned to America/Chicago now, plus DST and New Year cases), CI, and an independent
  review. Never run on a phone.
- The pre-emergent reminder (D-104 spec section 3, D-108). NATIVE CHANGE (expo-notifications)
  and RISKY UI CHANGE for Home. One local notification a year at 9:00 AM on the open date of the
  saved hardiness zone (zone table, `b` half 7 days earlier, none for 11 and up): `Pre-emergent
  window is open` / `Zone 8a soil usually nears 55F in the next few weeks. Get it down before
  crabgrass sprouts.` Tap opens Home (not over an open form). Home's season row now picks one of:
  `Pre-emergent reminder` (tap shows the iOS prompt; never asked on launch), `Pre-emergent
  reminder set` / `Mar 1 - Zone 8a` (opens the location sheet), `Set your hardiness zone to get
  one` (Jan and Feb, no zone), `Pre-emergent window is open` / `Zone 8a - Mar 1 to Mar 25`
  (switches to Mow, through 14 days after close), then the Season Recap. Rescheduled on every Home
  load and after a zone save. No push token, no entitlement. Device-only checks for the digest:
  the iOS permission prompt, and that the notification fires at 9:00 AM local (set a test zone
  whose open date is tomorrow, or move the phone's date). Verified by types, 1498 unit tests, CI,
  the config introspection (entitlements: HealthKit only), and an independent review (its
  should-fixes done: a tap no longer pops an open form, a failed ask shows an Alert, edge tests).
  Never run on a phone.
- The season opener (D-104, spec section 2). RISKY UI CHANGE for Mow saved. Derived, never
  stored: the earliest pre-emergent of the current local calendar year (not one dated after
  now). The current streak no longer counts weeks before the opener's week, so on the day the
  first pre-emergent is logged a winter streak of leaf cleanups drops to 1 (say this once in the
  digest); the longest streak is untouched. Mow saved for the opener reads `2027 season open`,
  the ring label `SEASON WEEK`, and `Your streak starts fresh today.` (or `Season open since
  Mar 2.` for a late log), with no best pace line. The share card reads `SEASON OPEN` over the
  year with sq ft, time, and temp cells (`Share season open`, also from Home). Mow detail adds a
  `Season` row (`2027 season opener`) and the Log card a `Season opener` pill. Verified by
  types, 1448 unit tests (also run under America/Chicago), CI, and an independent review (its
  should-fixes done: a future-dated pre-emergent zeroed the streak, the "today" line compared
  weeks not days, the Season Recap now opts out of the cut, year-edge tests). Never run on a
  phone.
  Check on device: (1) the three job chips on one line on your phone; (2) the Rate row: the
  decimal keypad, the unit chips and caption beside them; (3) the Watered in control; (4) the
  rows above the keyboard.

- Log a past mow (approved by Kent 2026-12-01). SMALL UI CHANGE. Home has a grey text
  button, `Log a past mow`, under its filled action (`Start mow` or `Share last mow`, and on the
  empty state), hidden while a mow is running. It opens Save mow titled `Log a past mow`, with a
  `WHEN` card in place of the timer summary: Date (no later than today), Start time, Duration in
  minutes (empty, must be typed), and the job; photos and details are as usual. Save checks the
  duration (1 to 1440 minutes) and that the session ends before now, and has no short-mow
  confirm. The session is saved as unpaused (it ends the typed minutes after it starts). The
  unfinished-mow recovery at launch (`Log it manually?` > `Yes`) now opens the same editable
  form, prefilled; saved untouched it keeps its exact times. Weather is today's conditions, so a
  hand-logged session gets it only if it ended in the last 30 minutes (a recovered mow used to
  get today's weather however old it was); steps and distance are still read from Health for
  the window. Mow edit's date, time, and duration rows are now the same shared component (no
  visible change; its pickers are now disabled while saving). Verified by types, 1350 unit
  tests, CI, and an independent review (its should-fix, a recovered mow losing its seconds and
  paused time, was fixed before merge). Never run on a phone. Check on device: (1) the text
  button's spacing under the filled one; (2) the compact date and time pickers in Save mow and
  that the date picker stops at today; (3) the minutes field above the keyboard.
  Known limits: a hand entry is not checked against mows already logged at the same time, and
  the `mow_saved` event does not say whether a mow was timed or typed.

- UI smoke flows (CI and dev tooling, nothing in the binary changes for users). A Maestro flow
  walks Home, Log, a Mow detail, Lawn, Profile, Statistics, Garage, and the Mow tab on an iOS
  simulator and saves a screenshot of each. It runs on a free GitHub macOS runner with a
  development build (the new `smoke` EAS profile, reused by native fingerprint) and a demo log
  written by a development-only seed (`src/dev/smokeSeed.ts`; it never runs in a release build,
  and dev bundles send no analytics). Verified by types, unit tests, CI, and an independent review
  (its fixes done before merge). The flow passed on GitHub on 2026-12-09 on PR 128:
  ten screenshots, Home through the Mow tab. The simulator app took one EAS build.

- Corrections to built screens (the redesign spec's five fixes to phases 1 to 4). RISKY UI
  CHANGE for the name tags and the tab bar. (1) Lawn tab name tags now sit on the widest part of
  each zone (an L-shaped zone's tag lands on grass, not in the notch), stay 6 inside the panel,
  and the smaller zone's tag is left off when two would overlap; tags no longer grow with Dynamic
  Type, and a long name is cut inside its box. (2) `Leaf cleanup saved` shows bags in the middle
  cell when logged (`4` over `bags`), else sq ft, like the Log card. (3) Mow edit: changing a mow
  with a height of cut or tools to a leaf cleanup now asks `Change to leaf cleanup?` / `Keep as
  mow` / `Change` before it drops them. (4) Statistics with no sessions omits `Longest 0 weeks`.
  (5) Under Reduce Transparency the tab bar is solid white (the blur and wash are dropped; it
  also follows the switch live). Fold-ins: the lawn drawing status pill is now announced to
  VoiceOver on change (once at the end of a handle drag, not on every move); the address results
  card has the chrome shadow; the unused `runnerUpTool` stat is gone. Verified by types, 1313
  unit tests, CI, and an independent review (its should-fixes done before merge: tag width
  capped to its placed box, no announcement flood while dragging, more tests). Never run on a
  phone. Check on device: (1) Lawn tab tags on an L-shaped zone and on two small zones side by
  side; (2) Settings > Accessibility > Display > Reduce Transparency on: the bar reads solid
  white; (3) with VoiceOver on, place points on the drawing screen and hear the count.

- Redesign phase 5, lawn drawing chrome. RISKY UI CHANGE (gestures over the map). Built to
  the spec's state table: a white `Cancel` pill top left and a white status pill top right
  (`Tap to place points`, `3 points - Tap to place`, `4,820 sq ft - 6 points`), the address
  search under them only while there are 0 points, and a white bottom bar in the tab bar's box
  with three slots (`Draw` / `Undo` / `Done`, then `Edit points` / `Redraw` / `Save lawn`).
  Done turns filled from 3 points. The ring line and handles are white, the closed fill 45
  percent. Behaviour changes: `Remove` is gone from this screen (delete lives on the zone
  card); `Done` lands on the closed lawn with Edit points off; the toggles lose `: ON` /
  `: OFF`; a missing or unreadable zone in edit mode says `This zone is no longer on your
  lawn.` and goes back; a failed save alerts and leaves the drawing as it was; placing the
  first point cancels a search still running; copy is ASCII. The `border` color token is
  deleted, and Home's lifetime sq ft uses the shared `formatCompact` (9,960 now reads `10k`,
  not `10.0k`). Verified by types, 1292 unit tests, CI, and an independent review (its
  should-fixes done before merge: the search race, a note-card type token, handle and
  spinner tokens). Never run on a phone. Check on device: (1) the white pills, ring and
  handles over a pale roof or dormant Bermuda; (2) the bottom bar against the home
  indicator; (3) dragging a handle near the bar and near the status pill; (4) tapping the
  map right after submitting an address.

- Redesign phase 5, Garage and equipment form. RISKY UI CHANGE (the form's controls are new).
  Garage: one group per type under a singular eyebrow (`MOWER`), each piece a white card with
  its name, `Brand Model` under it only when it has a nickname, outline pills (power source;
  drive type when set), and a chevron; the type line inside the card is gone; `Add equipment`
  moved from the top to the bottom. The empty state is centered. The form is one white card
  with sentence-case labels, grey filled text fields, and new segmented controls (a grey
  trough with the chosen segment raised in white, one line, never wrapping; the drive type
  segment reads `Self-prop.`, VoiceOver and the Garage pill keep `Self-propelled`).
  `Save equipment` sits under the card, `Delete equipment` in red under it in edit mode.
  Behaviour changes: tapping the chosen drive type clears it; a failed read of a piece now
  shows the error state with Retry (it hung on a blank screen before); `Couldn't save` now
  reads `Could not save`; `Saving...` replaces a non-ASCII ellipsis; the scroll view moves
  out of the keyboard's way. Verified by types, 1275 unit tests, CI, and an independent
  review (its findings fixed before merge: Save read `Saving...` during a delete, tokens split
  per job). Never run on a phone. Check on device: (1) the segmented controls at 40 pt: does
  `Self-prop.` fit its segment, and does a selected segment read clearly against the trough;
  (2) the Nickname field above the keyboard; (3) Garage with three groups and the button at
  the bottom; (4) the empty Garage at a large text size.

- Season Recap card (D-103, approved 2026-12-01). RISKY UI CHANGE (new card content and two
  new entry points). From Dec 1 to the end of February, when the season has at least one mow,
  Statistics opens on a `2026 SEASON` card (`18 mows - 42.5 hours`, then `Share your season`,
  the screen's only filled button) and Home shows a `Your 2026 season` row under ALL TIME
  (hidden while a mow is running). Both open the share sheet with the no-photo card: `2026
  SEASON` top right, your whole lawn, `MOWS IN 2026` over `18 mows`, then hours (minutes
  under an hour), sq ft mowed (`186,000`; `1.2M` from a million), and longest weeks in a row,
  with `Mar 14 - Nov 30` in the footer. A season is the calendar year in local time; January
  and February show last year; nothing shows Mar 1 to Nov 30. Leaf cleanups count toward
  hours and the streak, not the mow count, sq ft, or the dates. Free, no gate (Pro does not
  exist yet). Verified by types, 1259 unit tests, CI, and an independent review (its one bug,
  a malformed stored session reading `NaN hours`, was fixed before merge). Never run on a
  phone. Check on device: (1) Statistics and Home both show the season entry now (it is
  December); (2) the share preview on a small phone: three cells with `186,000`-wide numbers
  in the middle, and `18` / `mows` on one baseline; (3) the Home row's spacing under ALL TIME.
  One choice to know about: a drawn lawn whose zones were all deleted after mowing drops the
  sq ft cell instead of showing `0`, like any cell with no data.

- Redesign phase 5, share card and share sheet, with the share card half of D-100 and the
  wordmark overlap fix. RISKY UI CHANGE, look at this first. The card (1080 x 1080) is rebuilt
  to the spec: no rings. No photo: the gradient wordmark and the date on top, your striped
  lawn (the zones that session covered), `MOW TIME` over the time in big type, a rule, up to
  three cells (sq ft, sq ft/min, temp; full numbers like `6,200`), and tools at the left of the
  footer with `getklippa.com` at the right. With an After photo: the photo under a dim, the
  date top right, and one column at the bottom (hero, rule, cells, then the white wordmark and
  the URL in the same row); no lawn and no tools line. A leaf cleanup with bags shows
  `LEAVES BAGGED` over `4 bags` with time, miles, temp; without bags it shows `LEAF CLEANUP
  TIME` with sq ft, miles, temp; its methods replace the tools. The share sheet is the white
  sheet with a grabber, titled `Share mow` or `Share leaf cleanup`, the preview on a grey
  panel, `Share` then `Close`. A capture or share failure now says `Could not share` and
  leaves the sheet open (it failed silently before); cancelling the iOS sheet shows nothing.
  Verified by types, 1234 unit tests, CI, and an independent review (its findings fixed before
  merge: malformed stored tools, the white wordmark on its token). Never run on a phone.
  Check on device, most risky first: (1) the wordmark overlap Kent saw on 2026-12-06: share a
  mow with an After photo, a time over an hour, and three cells; the wordmark must sit in its
  own row under the stats; (2) white text over a bright After photo; (3) the lawn drawing on
  the no-photo card (scaled up from the app's art, so stripes are wide); (4) the 156 px hero
  and `4 bags` on one baseline; (5) the sheet's bottom edge and the preview size on a small
  phone; (6) the 2026-12-06 leaf cleanup's card reads `LEAVES BAGGED` / `4 bags`.
  Known limits: Mow detail's Share no longer re-reads the log (the card does not compare
  against your other mows any more); the efficiency ring is gone for good (the pace against
  your best is the `Best pace yet` pill on Mow saved).

- Leaf bags on the Log card (D-100, Kent's ask of 2026-12-06). SMALL UI CHANGE. A leaf cleanup's
  card now reads time, bags, miles (`4 bags`, `1 bag`) where it used to read time, sq ft, miles.
  A mow is unchanged and keeps sq ft even when it bagged clippings. A leaf cleanup with no bags
  falls back to sq ft, and with no lawn drawn either the stat is left out. No steps stat was
  added. Model only (`buildLogCard`); no layout or storage change. Verified by types, 1235 unit
  tests, CI, and an independent review. Never run on a phone. Check on device (low risk): the
  Log card for the 2026-12-06 leaf cleanup shows `4 bags` after the time.
  One choice to know about: a leaf cleanup saved with the stepper at `0` bags (mulched in
  place) shows sq ft, not `0 bags`. Mow detail still shows the recorded `0 bags`.
  Not done yet: the share card half of D-100 and the wordmark overlap bug land with phase 5.

Earlier: 1.0.0 (17), queued 2026-12-03 with redesign phases 1 and 2. Build 16
(phase 1 only) was queued an hour earlier. Whether either landed is unverified from here:
https://expo.dev/accounts/cktollettes-team/projects/yardwork/submissions/601bc97a-41ff-4844-b56b-b8ddb747902a
Build 15 (2026-12-02) was confirmed in TestFlight by Kent; build 14 never landed.

Shipped since the last digest (in builds 18 and 19):

- Redesign phase 4, Statistics, Profile, location sheet, Lawn (D-099). RISKY UI CHANGE, look at
  this first: three screens and one sheet are rebuilt. Statistics opens on a `LAST 12 WEEKS` card:
  `4 week streak` over `Longest 12 weeks`, `42 min` / `this week` on the right, and twelve bars
  of minutes per week (this week dark green, earlier weeks light, a week with nothing a short
  grey stub), then `LIFETIME` (mows, hours; sq ft mowed, sq ft/min), `HABITS` (days between
  mows, mows / week; average HOC, most-used tool) and `LAWN AREA` with `Manage zones`. A stat
  that needs more data shows a three-segment progress bar, where you stand (`1 of 3 mows`), and
  what unlocks it. Profile has no title bar: a white circle with your lawn's outline, the name,
  the location line ending in a green `Edit`, four stats on the ground between two hairlines
  (mows, hours, wk streak, miles), then the list card and the feedback card. The location sheet
  is a bottom sheet with a grabber, `Shown on your profile. Never tracked.`, grey filled
  fields, and the hardiness zones on one line that scrolls sideways. Lawn has a large `Lawn`
  title, your striped lawn with a white name tag on each zone, `TOTAL LAWN AREA` at 32 pt, one
  card per zone (name and area; grass type pill; `Retrace` and `Delete`), `Add zone`, and an
  `Equipment garage` row with the piece count. Tapping a zone's name or its grass pill opens
  the name field and the grass type chips inside the card. Verified by types, 1222 unit tests,
  CI, and an independent review (its findings were fixed before merge: the zone name field
  under the keyboard, a saved hardiness zone opening off screen, small tap targets on the zone
  card, a failed rename closing the editor, and `10.0k` rounding). Never run on a phone.
  Check on device, most risky first:
  (1) Profile under the status bar and Dynamic Island (no title bar now), and the name at 26 pt;
  (2) Lawn: the name tags sit on their zones (the tag goes at the middle of each zone's
  bounding box, so on an L-shaped zone it can land off the grass, near the panel edge it can be
  cut off, and two small neighbours can overlap), and the `Lawn` title against the status bar;
  (3) Lawn: tap a zone name, tap the name field: the field stays above the keyboard, typing a
  new name and tapping the name line again saves it and closes the editor (if a save ever
  fails, the editor stays open and says so each time; clearing the field closes it);
  (4) Statistics chart: bar widths and the 4 pt rounded tops, a week with one short mow next to
  a long one (the short bar is at least 6 pt), and the stubs sitting on the baseline;
  (5) location sheet: open it with a zone already saved: the row should open scrolled to that
  zone (filled green); City stays above the keyboard; the sheet's bottom edge on a small phone;
  (6) Statistics with 3+ mows but fewer than 3 with a height of cut: the line `1 of 3 mows with
  a height of cut` beside the bar probably wraps to two lines, say if it looks wrong;
  (7) Profile: a long location line wraps with `Edit` at its end; the `>` chevrons are drawn
  now, not typed; (8) Lawn empty state (delete your zones or a fresh install): dashed outlines,
  `Draw your lawn`, the garage row; (9) the equipment form's brand chips are dark green when
  chosen now (they were light green), ahead of the rest of phase 5.
  Things that changed on purpose: the first HABITS hint reads `Log 2 more mows to unlock
  averages.` (the spec's text; the frame's longer line also promised average HOC and most-used
  tool, which a third mow does not deliver without a height of cut or a tool on three mows);
  the runner-up tool row is gone from Statistics (not in the approved frame); `Delete` on a
  zone is grey text, not red (the confirm alert is unchanged); the Statistics row on Profile
  reads `1 mow`, not `1 mows`; a zone rename, grass type, or delete that fails to save now
  says so (it failed silently before); Profile's feedback card no longer sits under the tab
  bar when the profile fails to load.
  Known limits: the chart and the streak count Monday to Sunday weeks in UTC, so in Texas the
  week turns over at 6 or 7 pm on Sunday and a Sunday evening mow lands in the next week (the
  rule is as old as the streak; the chart is the first place it is labelled `this week`, see
  Recommended adds); the chart counts leaf cleanup minutes so it agrees with the streak, under
  a headline that says `min`, not `mowing`; with no sessions at all Statistics reads `0 week
  streak` and `Longest 0 weeks`.

- Redesign phase 3, Log and Mow detail (D-098). RISKY UI CHANGE, look at this first: two screens
  are rebuilt and one is new. The Log is a feed under a large `Log` title, grouped by month
  (`NOVEMBER 2026` with `4 mows` on the right; a leaf cleanup is counted on its own, `3 mows - 1
  leaf cleanup`). Each card shows the day, up to three stats (time, sq ft, miles), the After
  photo, pills (HOC, temp, tools), and one line of notes; a leaf cleanup says `LEAF CLEANUP` on
  the right of the day and its pills are its methods. Tapping a card (or Home's last-mow card)
  now opens a READ view: the photo with a `Before` / `After` toggle, or your striped lawn
  (LawnArt, new) when there is no photo; the time at 48 pt; two stat rows (sq ft, sq ft/min,
  height of cut; steps, miles, bags); then weather, zones, tools, notes; and `Share mow`. `Edit`
  in the top right opens the old form, restyled into the Save mow cards (`WHEN`: date, start
  time, duration, job; photos; optional details), with `Save changes` and a red `Delete mow`.
  Weather and steps moved from the form to the read view. Verified by types, 1109 unit tests,
  CI, and an independent review (its two findings, uneven spacing between months and a blank
  block for a Log photo whose file is missing, were fixed before merge). Never run on a phone. Check on device, most risky first:
  (1) the Log title against the status bar and Dynamic Island (the tab has no navigation bar
  now; the 30 pt title size was meant to be settled on a phone); (2) LawnArt on a mow with no
  photo: stripes inside the outline, shape not stretched, both zones in their real positions,
  and how a long thin lawn looks in the 150 pt panel; (3) the 48 pt time on a mow over an hour
  (`1:02:18`); (4) the Before / After toggle over a bright photo; (5) the date and time pickers
  inside the `WHEN` card rows on the edit form (the compact pickers are native and their size
  is a guess), and notes against the keyboard; (6) Edit, change the notes, Save: the read view
  shows the change; Edit, Delete: you land back on the Log, not on an empty detail screen;
  (7) scroll the Log to the last card: it clears the tab bar; (8) a Log card with four tool
  pills on a small phone (they wrap).
  Known limits: Share moved from the header to the button at the bottom of the read view; the
  read view of a leaf cleanup still shows the `sq ft` covered (same as Mow saved); miles read
  to two decimals here (`1.62`, as drawn) and one on Mow saved.

- Anonymous usage analytics and crash reports (PostHog, D-093, D-097). NO UI CHANGE, nothing to
  look at on the phone. Starting with Saturday's build the app sends four things to PostHog US:
  `Application Opened`, `$screen` (the route name only), `mow_saved` (job, has photo, tool count,
  has HOC, has notes: counts and categories, never the record), and `$exception` (uncaught JS
  errors and unhandled promise rejections: the error type and bundle positions; the message is
  sent only for engine errors such as TypeError, scrubbed word by word, and withheld for every
  other error; at most 10 non-fatal reports per launch). The only ID is a random per-install
  UUID in app storage; `identify` is never called;
  GeoIP is off on every event; no person profiles. Release builds only: a dev build and the test
  runner send nothing. It is a small first-party client for PostHog's capture endpoint, not the
  PostHog SDK (D-097), so there is no new native module and no build risk from this item.
  Device details sent: iOS version, app version and build, language, time zone. The iPhone model
  and screen size are NOT sent (the policy allows them; they would need `expo-device`).
  Verified by types, 1040 unit tests, CI, and an independent review whose two privacy findings
  (free text surviving the first message scrubber and stack parser) were fixed by making both
  allowlists before merge. Never run on a phone, and
  NOT VERIFIED AGAINST THE LIVE ENDPOINT: the agent sandbox cannot reach `us.i.posthog.com`, so
  the request shape follows PostHog's capture API docs and has not been seen to ingest.
  FIRST RUN AFTER BUILD 18 IS ON KENT'S PHONE: query the PostHog project (MCP: events where
  `$lib` = `klippa-app`) and confirm `Application Opened`, `$screen`, and `mow_saved` arrive, that
  no event carries `$geoip_*` or `$ip` properties, and that no person profile was created. If
  nothing arrives after Kent has opened the build, treat it as a bug and fix it first.
  Check on device (Kent, 1 minute, low risk): open the build, save a mow, background the app.
  That is all; an agent session checks PostHog. One behaviour to know about: on a fatal JS
  crash the app now holds for up to 1.5 seconds (to write the report to disk and try to send
  it) before it closes, so a crash may look like a brief freeze first.
  Known limits: crashes inside native code (Mapbox, HealthKit) are not reported, only JS errors;
  Apple's crash logs in App Store Connect cover those. Stack frames are positions in the minified
  bundle until source maps are uploaded (see Recommended adds). Kent's own usage is counted like
  anyone's. Events queue on disk (200 max) and send in the foreground and on backgrounding;
  a failed send retries with a growing delay. A failure inside analytics leaves no trace on a
  release build (it is quiet by design), so the PostHog check above is the only signal. A crash
  report says where, not what: plain `Error` messages are withheld, so expect to read frames.

- Translucent tab bar and the build number in feedback (PR #107). RISKY UI CHANGE, look at the
  tab bar first: its look cannot be judged without a phone. The floating tab bar is now a
  blur of whatever scrolls beneath it under a 72 percent white wash (was 96 percent white),
  per the redesign spec. Two NEW NATIVE MODULES (`expo-blur`, `expo-application`), so this is
  also the first build that proves they compile: if Saturday's EAS build fails, start here.
  The feedback email's diagnostics line now reads `Klippa 1.0.0 (18) - iOS 18.2`, with the
  build number read from the installed binary. Verified by types, 915 unit tests, CI, and an
  independent review. Never run on a phone. Check on device: scroll Log or Home under the tab
  bar (content should show through softly, labels must stay readable over a photo or a dark
  row); the bar's shadow (it may read heavier or show through the bar now that the bar is
  translucent); the blur strength, which is a guessed starting value
  (`TAB_BAR_BLUR_INTENSITY` 60 for the spec's 26 pt); Settings > Accessibility > Reduce
  Transparency on (the bar should turn solid or near it); background the app, come back, and
  check the bar still blurs; and Send feedback shows the build number.

- Bigger K on the app icon, at Kent's request on 2026-12-05. The K now fills about 67 percent of
  the icon width (was 48 percent); same mark, same green, just scaled up and centered. Assets
  only. Verified by rendering the file and by CI. Never run on a phone. Check on device: the home
  screen icon (restart the phone if the old one sticks) and that the mower wheel is not crowded
  by the rounded corner.

- New app icon and launch screen (PR #104), pulled forward at Kent's request on 2026-12-03.
  The icon is the delivered green icon (`assets/brand/app-icon-green-1024.png`: white K with
  the mower, on `#2E5E43`), replacing the old K with the figure. The launch screen is the same
  K in `primary` on `#F4F4F5`, replacing the old mark on `#F2EDEB`. Assets and `app.json` only,
  no code. Verified by rendering the files and by CI. Never run on a phone. Check on device:
  the home screen icon (iOS can keep showing the old one until the phone restarts), and the
  size of the K on the launch screen (200 pt wide canvas, the K is about 160 pt).

- Leaf cleanup as a job (PR #103, D-096). UI CHANGE, look at it on a phone. Save mow has two
  chips in the summary card (under the coverage line, or under the duration with no lawn
  drawn), `Mow` (default) and `Leaf cleanup`. Leaf cleanup drops the height of
  cut row, turns `Clippings bags` into `Leaf bags`, swaps `Tools` for `Method` (`Sweeper`,
  `Blower`, `Mulching mower`, any number), and the button reads `Save leaf cleanup`. It keeps
  the week streak and fills the ring, and counts toward hours and miles. It is not a mow, so it
  stays out of the mow count, days between mows, area mowed, sq ft/min, `Best pace yet`, and
  average HOC. Home reads `LAST LEAF CLEANUP` and `Leaves cleared this week`; the Log card
  shows `Leaf cleanup` and the methods as pills; the edit form can relabel a session either
  way. Storage is additive (schema v16, two optional fields, nothing rewritten). Verified by
  types, 911 unit tests, CI, and an independent review. Never run on a phone. Check on device:
  the two job chips in the Save mow summary card; `LAST LEAF CLEANUP` and the `Leaves cleared this
  week` pill beside the streak ring on a small phone (both are longer than the mow wording);
  the three method chips wrapping on a narrow phone.
  Relabelling a mow as a leaf cleanup in the edit form drops its stored height of cut and
  tools for good (no confirm); the bag count is kept. Profile reads `Last leaf cleanup: ...`
  when the log has no mow yet.
  Known limits: the timer still says `Start mow` and `MOWING` while you clear leaves, because
  the job is picked at save time; the share card names the job in its tools line but is
  otherwise the mow card until phase 5; Mow saved and the share card still show the `sq ft`
  covered for a leaf cleanup.

Shipped since the last digest (phases 1 and 2 are both in build 17):

- Redesign phase 2, record and save (PR #101). RISKY UI CHANGE. The Mow tab is now a bare 88 pt
  clock with round controls (`Start`; `Pause` while mowing; `Resume` and `Finish` when paused, so
  finishing from the Mow tab is Pause then Finish); the first-mow sheet is a bottom sheet; Save
  mow is three cards (summary, photo tiles, optional details with steppers and chips); a save
  now lands on a new `Mow saved` screen with the streak ring, a `Best pace yet` pill when
  earned, `Share mow`, and `Done`. Verified by types, 841 unit tests, CI, and an independent
  review. Never run on a phone, and the 88 pt clock size merged unsettled (the spec wanted it
  checked on a device first). Check on device: the clock at `H:MM:SS` width and whether digits
  jitter; the round controls against the tab bar on a small phone; the Mow tab under the status
  bar with no header; the height of cut row on a narrow phone or large text size; notes against
  the keyboard; Mow saved centering, that swipe-back is disabled, and `Done` landing on Log.


- Redesign phase 1, foundation and Home (PR #100). RISKY UI CHANGE, look at this first. The whole
  app moves to a light grey ground with white cards; the dark tab bar and raised MOW button are
  replaced by a floating white pill with five tabs; Mow is now a tab; Home is rebuilt around the
  last mow, a streak ring, and one button; times read `42:18`; `Finalize` is `Finish`. Verified by
  types, 743 unit tests, CI, and an independent review. Never run on a phone. Check on device:
  the tab bar sits 16 pt from the bottom edge and overlaps the home-indicator zone on Face ID
  phones (as drawn; say if it feels too low); the last row of every tab clears the bar; banner
  plus bar on a small phone; log two mows in one session and confirm the banner shows on the
  second; cold start during a mow lands on the Mow tab; the striped Mow icon and the streak ring
  render cleanly; Profile, Log, Lawn, and Garage still use their old layouts on the new ground
  until phases 3 to 5.

Shipped since the last digest (in build 15):

- Send feedback row on Profile (D-092). Opens the user's mail app on a prefilled email to
  klippaapp@gmail.com with one diagnostics line (app version, iOS version). No server, no data
  collected in-app, JS only. Device check by Kent on build 15, 2026-12-02: the row opens his
  mail app with the prefilled draft. Kent closed this item the same day. No feedback email had
  arrived in klippaapp@gmail.com when it was closed (his test send from Yahoo failed on the Yahoo
  side), so delivery is unobserved, not disproven. No follow-up task: the digest session's routine
  inbox search will show the first one that lands.
  Known limit: the line carries the marketing version (1.0.0), not the build number, so builds
  are told apart by send date for now.

- Site, not the app build: new "Your data" page at getklippa.com/trust.html once Cloudflare Pages
  deploys `main` (backlog: privacy trust page). A one-screen-per-section summary of the policy:
  what stays on the device, the five cases where something leaves it and who receives it
  (Mapbox, OpenWeather, PostHog, the signup form, email to us), what we do not do, and how to
  stop or delete. Built from the policy's own sentences so the two cannot disagree; an
  independent review compared them line by line and its findings were fixed before merge.
  Linked from the landing page footer, the "never sold" line by the signup form, and the top of
  the policy. No JavaScript. Verified by rendering at phone and desktop width; the live deploy
  was not checked from here.

- Site, not the app build: privacy policy rewritten for analytics and crash reports (D-093),
  effective 2026-12-02, at getklippa.com/privacy.html once Cloudflare Pages deploys `main`. It
  also now says what the old policy left out and the app or site already does: saving a mow sends
  the lawn-center coordinate to OpenWeather for the weather stamp, address search text goes to
  Mapbox, Apple Health is read on device only, and the signup form stores country and browser type
  next to the email. Contact now covers emails from Send feedback
  (D-092). "No analytics" and "No crash reporting" are gone from the do-not list; never sold stays.

Reading tester feedback: Kent connected klippaapp@gmail.com as a second Gmail connector on
2026-12-02 (read confirmed that day in a live session; not yet confirmed in a scheduled run). Two
Gmail connectors are attached, so pick the one whose tool description says "Account address:
klippaapp@gmail.com" and search `subject:"Klippa feedback"`. The digest session folds what it
finds into Recommended adds. Read only: do not send, label, or delete in that inbox.

## Site and design track (files: `site/`, `functions/`, `docs/design/`, Figma)

0. From the app track, 2027-01-01 (Apple 2.5.1), fold into redesign.md: the Mow tab hint is `Keep
   your phone or watch on you so Apple Health can count your steps.`; Mow detail has a caption
   `Activity from Apple Health` (caption, textSecondary) under the effort stats when any came from
   Health; Profile has a Health line above the weather credit.

0. From the app track, 2026-12-31 (item 30, D-137), fold into redesign.md "Lawn drawing", "On
   the map": in Closed, editing, each edge has a mid-edge handle, a 12 white (`mapChrome`)
   circle with a 2 px `primary` edge at 80 percent opacity, touch target 36 (8 padding, 4
   hitSlop), drawn under the vertices. Dragging one adds the edge's middle as a point on the
   first movement and moves it; a tap adds nothing (Undo is off on a closed ring). Every handle
   hides during any drag. VoiceOver: `Add a point between points 2 and 3`, activate adds it.
   The status pill still reads `Drag a point`; change it in the spec if you want the dots named.
0. From the app track, 2026-12-31 (item 31, D-138), fold into redesign.md "Mow detail": the
   second StatRow is steps, miles, cal, bags (`cal` is Health's active calories, shown only
   when 1 or more; VoiceOver reads `412 calories`), so it can hold 4 cells. The leaf cleanup
   sentence ("the second reads steps, miles, bags") changes the same way.
0. From the app track, 2026-12-31 (Pattern planner PR 1, D-139), fold into pattern-planner.md:
   the preview sits on a `background` panel (radius 8) inside its card, like the Lawn card's
   art, so the white `N` tag has ground under it (white on the white card would vanish); the
   tag reads `North is up` to VoiceOver. Three type tokens were added, one job each:
   `patternPlan` 17, `patternSuggested` 11, `compassTag` 11. The SegmentedControl sits on the
   ground as the spec says, so its `background` trough does not show there; only the white
   selected segment does. Say if it should move onto a card.
1. Redesign spec upkeep. `docs/design/redesign.md` is current as of 2026-12-12 (local weeks,
   the dormant rule, and the usage data switch folded in). As of 2026-12-07 it matched what
   phases 1 to 4 shipped (every "From the app track" note that sat here is folded in), covers
   leaf cleanup on every screen, and specifies phase 5 state by state. Figma file
   https://www.figma.com/design/ozY93vYzJDWc5RFf2V29aY, page `04 App screens`; new section
   62:439 holds three lawn drawing states and the two leaf cleanup share cards. Standing work:
   answer spec questions in the spec, not in PRs. When the app track leaves a note here after a
   phase, fold it in and delete the note. Not drawn, and not needed unless a build asks: Mow
   edit, the Garage empty state, the share sheet (all specified in text).
   `docs/design/pre-emergent.md` matches what shipped in #132 to #134 as of 2026-12-11 (the
   built copy and confirms are folded in; the fall pre-emergent question is noted there as
   open with Kent).
   `docs/design/pre-emergent.md` has D-119 folded in (2026-12-22; the fall question is closed).
   `docs/design/yard-report.md` (D-120) is the Monthly Yard Report spec, ready 2026-12-22.
   It shipped in #167; D-121 is folded in (2026-12-23).
   `docs/design/grass-growth.md` (D-115, D-116) and `docs/design/smart-checklists.md` (D-117,
   D-118) match what shipped in #154/#155 and #158/#159 as of 2026-12-17.
   The December Figma file (LGL88AtvXehzHeBCOJeGJd) is superseded. Figma notes: a paint bound to
   a color variable ignores paint opacity, so every tint is its own variable; the screen frames
   are vertical auto-layout, so an overlay added to one needs `layoutPositioning = 'ABSOLUTE'`.
2. Site screenshots come from the `smoke-screenshots` branch (refreshed by every smoke run).
   The dev client draws a floating gear button top right; the site copies have it painted out
   (ground and card corner redrawn, nothing else touched). Refresh the four `site/shot-*.png`
   and `og.png` when a screen on them changes visibly. Since #145 the smoke flow
   hides that button, so captures from runs after 2026-12-13 need no edit.
3. Standing rule: `site/trust.html` ("Your data") is the plain-language summary of
   `site/privacy.html` and reuses its sentences. Any PR that changes the policy changes the
   summary in the same PR, and the reverse.

4. Launch (D-122): "beta" is out of `privacy.html` and `trust.html` (2026-12-28, effective date
   Dec 28; the Open-Meteo lines say the request may carry our key, true before and after App
   track item 18 switches to the paid endpoint; that PR can change "may carry" to "also carries" on
   both pages). The support page is live as
   `site/support.html` (2026-12-23; support URL for the listing: https://getklippa.com/support.html),
   linked from every footer. On launch day swap the TestFlight buttons on `index.html` for the App Store link.
5. Specs for v1.5 (App track item 20), one at a time. Stories share card done 2026-12-24
   (`docs/design/share-stories.md`, D-123, built #174); Camera overlay done 2026-12-25
   (`docs/design/camera-overlay.md`, D-124); First-run flow done 2026-12-26
   (`docs/design/first-run.md`, D-129, App track item 23); the site search work (item 6b) done
   2026-12-28; Lawn Album done 2026-12-29 (`docs/design/lawn-album.md`, D-135); Community done
   2026-12-30 (`docs/design/community.md`, D-136, App track item 22); Pattern planner done
   2026-12-31 (`docs/design/pattern-planner.md`, D-139, App track item 20). The v1.5 specs are
   all written. Badges and the monthly challenge done 2027-01-01 (`docs/design/badges.md`,
   D-141, App track item 32). Next on this track: item 6 (search and listing) and the site
   follow-ups below.

6. Search and the listing feed each other (Kent, 2026-12-26). After the First-run flow spec, which
   comes first:
   a. Done 2026-12-27: `robots.txt`, `sitemap.xml`, a canonical link on every page, and the home
      title `Klippa - Lawn Mowing Log for iPhone` with the listing's words. Hero headline (Kent, 2026-12-31): `A good
      lawn is worth keeping track of.`, also the link preview title; the plain search phrase stays in
      the page title, meta description and subline. Kent's Search Console tag
      is in `index.html` and verified by Kent 2026-12-28 (property https://getklippa.com); never
      remove it. Kent submitted `sitemap.xml` in Search Console 2026-12-28.
   b. Done 2026-12-28: `site/pre-emergent-north-texas.html` (/pre-emergent-north-texas), in the
      sitemap and linked from the home footer. Dates come from `src/reminder/window.ts` (App track
      item 29 adds a test that keeps them in step). No top image yet: per 6d it takes the first
      screenshot of the App Store page it leads to, so add it with the Custom Product Page (6e). On
      launch day swap its TestFlight button for the App Store link with the home page's. After
      2027-01-15, check in Search Console that it is indexed.
   c. Later pages, one at a time, only where the app does the job: how big is my lawn, how often to
      mow Bermuda, a mowing log. Write the next one once Search Console shows what people search.
   d. Each page's top image is the first screenshot of the App Store page it leads to.
   e. Once Klippa is live: a Custom Product Page per use case, linked from its web page, with its own
      keywords (https://developer.apple.com/app-store/custom-product-pages/). Compare installs per
      page in App Store Connect. A winning phrase goes into the subtitle or keywords with the next
      app version.
   f. Apple Ads on the same phrases: not before installs are turning into logged mows, and only
      with Kent's yes to the spend.
   g. Search review (Kent, 2026-12-28): every two weeks from 2027-02-15, read the Search Console
      queries that found getklippa.com, then improve one page or propose one new one (this is how
      6c picks its next page). One useful page beats ten thin ones; no translations (US-only
      launch); Search Console only, no paid SEO tool. Before 2027-02-01, work out the simplest
      read-only access path (leading option: a Google Cloud service account that Kent adds as a
      Restricted user on the property) and hand Kent exact steps once, in the digest. Access touches
      credentials, so nothing is set up without him.
   h. Backlink drafts (Kent, 2026-12-28): once Klippa is live on the App Store, about five good fits
      a month (Texas lawn blogs, garden clubs, local news), each with a drafted email. Kent sends
      every email himself; sessions never send outreach. The pre-emergent page (6b) is what they
      link to.

## Recommended adds (for the digest)

From the monthly market scan, 2027-01-01 (two findings kept; nothing else tied to a backlog action):

- Spring scalp is not a scalping mistake (Guide, v1.x, S; fix to the shipped Monthly Yard
  Report, D-120). The Yard Report's HOC section and its Home card line flag `Scalping risk` when
  a height drops to two thirds or less (`SCALP_SHARE`, `src/report/yardReport.ts`). DFW owners
  scalp dormant Bermuda on purpose from late February to mid March, down to 0.5 to 1 inch (Zoysia
  0.75 to 1.25), so our launch market's first spring mow would be scolded for good practice.
  Action: for a warm-season lawn (Bermuda, Zoysia), skip the scalp line for the first drop of
  the calendar year in February to April, and word the month as the spring scalp instead. Ship
  in the first update after launch, before late February. Why: the one-third rule is right in
  season and wrong at green-up, and enthusiasts know the difference. Sources:
  https://neilsperry.com/2026/02/scalping-is-good-lawn-practice/ -
  https://lawnlove.com/blog/how-to-scalp-lawn/
- Year in Review, shaped by Strava's 2026 recap (Prove, v1.5, L; existing row, spec only for
  now). Strava's Year in Sport (2026-12-11) added year-over-year comparisons, lifetime
  milestones, and a card for next year's goal, and kept it for subscribers, which matches our
  "celebration is Pro". Its Rare / Legendary cards rank you against the whole community; we
  have no community data before v2, so compare the person to their own last season only.
  Action: note these three parts on the Notion row so the spec starts from them; no build
  before Badges. Why: December 2027 is our first full season and the recap is the moment
  people share. Source:
  https://9to5mac.com/2026/12/11/strava-revamps-its-annual-fitness-recap-with-new-insights-collectible-cards-more/

The Monthly Yard Report was added by Kent on 2026-12-22 (App track item 15).

Kent said yes 2026-12-28 to re-versioning three v1 rows (not cuts); done in Notion the same day:
Multiple before/after photos is v1.5 (with the Lawn Album), Treatment calendar and Spotify
listening stats are v2.

## Proposed cuts (for the digest)

- Per-tool usage breakdown (Prove, v1.5, S). Statistics already shows the most-used tool
  (`most used - 23 mows`), and the redesign took the runner-up tool row out for good (redesign.md,
  Statistics, HABITS). Mows record tool types, not which mower, so a breakdown per machine is not
  possible without a new field. Recommend cutting it.

- Card-level activity/calorie element (Prove, v1.5, S). Calories now show on Mow detail (item 31,
  D-138). On the Log card and the share card the third stat is already the activity-aware one
  (D-100) and a fourth crowds them, and Health numbers stay off community surfaces
  (`docs/design/community.md`). Recommend cutting it.

- Tasks on Mow was cut by Kent on 2026-12-22 (Killed in Notion; Smart checklists covers it).
- Marketplace and Remote consulting were cut by Kent on 2026-12-07 (D-101).

## Needs your call

Answered 2027-01-01 (Kent, "Yes"): add Strava's monthly challenge to the Badges row as a
consistency goal (no gap over a per-lawn limit, paused for dormancy and rain, one ease a month),
shipping after launch; and when Pro is designed, show one real stat from the person's own season
before asking them to pay (carried in "Plan what comes after v1"). Lock Screen widget stays as
planned after the January 26 submission; a weekly Monday recap and saved lists are skipped.


Nothing open. Answered 2026-12-27: Kent said yes to adding Coarse Location to the privacy label
(the step is under Blocked on Kent).

Earlier: Kent answered the 2026-12-20 digest on 2026-12-22 ("go with your
recommendation on all of the above"): yes to the Monthly Yard Report, yes to cutting Tasks on
Mow, yes to only a January to June pre-emergent opening the season (D-119, shipped).

Last digest sent: 2026-12-27 (before that, 2026-12-20, 2026-12-13 and 2026-12-07). PostHog on
2026-12-27: build 24 is confirmed on Kent's phone (6 events, last 2026-12-27 02:02 UTC); no
`$exception` from any build yet.

## Blocked on Kent (batched; handed over once, in the digest, with exact steps)

- Paid Apps Agreement (bank account and tax forms in App Store Connect > Business). Not needed
  yet. Needed before Pro is built, since in-app purchases do not load without it, and Apple can
  take a few days to process it. Shown 2026-12-07, shown 2026-12-13, shown 2026-12-20.
  2026-12-22: Kent submitted the bank account and W-9; both are processing at Apple. Leave this
  open until App Store Connect > Business shows the agreement Active, then move it to Done by Kent.
  Shown 2026-12-27.

- App Store submission, target 2027-01-26: attach the 2027-01-23 build, choose manual release, submit. Shown 2026-12-27.

- Watch five people who have never used Klippa open it for the first time, before 2027-01-23. Say
  nothing, note the first place each one stops, and send the notes. Shown 2026-12-26, shown 2026-12-27.

Done by Kent: site dead ends, 2026-12-29. TestFlight public link turned back on (join page
offers to join); www.getklippa.com redirects to the root via a Cloudflare Redirect Rule (Kent
confirmed /support on his phone).

Done by Kent: seller name, 2026-12-28. App Store Connect > Business shows Kent's own legal name
(not a family member's), so the listing's seller is Kent. Availability there is the default, 175
countries; see Needs your call on where to launch.

Done by Kent: launch countries set to United States only in App Store Connect, 2026-12-29 (D-133).

Done by Kent: Search Console verified and `sitemap.xml` submitted, 2026-12-28.

Done by Kent: privacy label updated and published 2026-12-28: Coarse Location added (App
Functionality, not linked, not used for tracking) beside Device ID, Product Interaction and Crash
Data. Search History left empty (address search text goes to Mapbox only to answer the search);
Kent did not say otherwise.

Done by Kent: weather key moved, 2026-12-29 (item 18a). Cloudflare rate limiting rule `Weather API`
(20 per 10 seconds per IP, Block; tested live, 21 passed and the rest got 429), the
`OPEN_METEO_API_KEY` Pages secret (tested live), and `EXPO_PUBLIC_OPEN_METEO_API_KEY` deleted from
Expo production. Build 24 was still the newest, so the key needs no rotation.

Done by Kent: Open-Meteo Standard plan, 2026-12-28.

Done by Kent: PostHog source map key, 2026-12-09: a personal API key scoped to "Default
project" with Error tracking: Write, stored as EAS production variables `HOG_PERSONAL_API_KEY`
(Secret) and `HOG_PROJECT_ID` (Plain text). App track item 5 is unblocked.

Done by Kent: App Privacy label published in App Store Connect on 2026-12-07 (D-093): Device ID,
Product Interaction, Crash Data, each not linked to the user and not used for tracking. Any
change to what the app sends (for example `expo-device` for the iPhone model) needs the label
updated to match before App Store submission.

## Spend this month (limit: $50 without asking)

- January 2027: no new spend. EAS builds: one TestFlight build dispatched 2027-01-01 (a day early, for
  launch testing) and a smoke simulator build the same day (native text change), 2 of 15.

- December 2026: about $29 (Open-Meteo Standard, bought by Kent 2026-12-28, monthly; confirm the
  exact price on the next invoice). Inside the $50 limit. EAS builds this month: 7 of 15 included iOS builds (build 14, 2026-12-01;
  builds 15 and 16, 2026-12-02; build 17, 2026-12-03; build 18, 2026-12-05; build 19, 2026-12-06), plus the smoke simulator build on 2026-12-09.
  2026-12-12: build 20, the smoke rebuild (run dispatched by hand), and build 21 (the source map
  check) make 10 of 15. 2026-12-13: build 22 (the late Saturday cron) makes 11 of 15. 2026-12-19: build 23 (Saturday cron) makes 12 of 15. 2026-12-26: build 24 (Saturday cron) makes 13 of 15; the smoke run that day ran about 14 minutes after a native change (expo-camera), so it likely rebuilt the smoke app too (14 of 15, unconfirmed). Plan per Kent's billing page on 2026-12-02: Expo Free, $0 a month, 15 iOS
  and 15 Android builds a month, low-priority build queue. Weekly builds use about 5 a month, so
  on-demand builds are free as long as the month stays under 15. Agent sessions cannot see the
  billing page; count builds here. The UI smoke workflow adds one simulator build after each
  native change: the first, 2026-12-09 (smoke profile), makes December 7 of 15.
- Coming: Apple Developer Program membership is current through 2027-07-18 (Kent, 2026-12-02).
  Renewal is $99, over the standing limit, so it goes to Needs your call in June 2027.
