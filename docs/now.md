# Now

The hand-off file between agent sessions. Each session works its own track from the top and
appends to the queues. The weekly digest session reports the queues to Kent, then clears what he
answered. Tracks run in parallel in separate daily sessions; stay inside your track's files.

## App track (files: `src/`, `App.tsx`, `app.json`, `eas.json`, `.github/`)

App track sessions run three times a day (5:41, 13:41, 21:41 Central) as of 2026-12-02, at Kent's
request, to move the redesign faster. One item per run.

SATURDAY BUILD PUSH (Kent, 2026-12-03): "wait til Saturday but let's add as much as possible to
the Saturday build." Until the scheduled build on Saturday 2026-12-05 13:17 UTC:
- Do not trigger a build by hand. Saturday's run is the build.
- A run may take a second item when the first is merged with green CI and a clean review. The
  review and test rules do not loosen: nothing merges half-built to make the build.
- Order for this push: the native batch is done (PRs #104 and #107; analytics turned out to need
  no native module, D-097), so phase 3, then phase 4.
- Stop merging app files after the Friday 21:41 Central run, so Saturday's build is what was
  reviewed, not what was mid-flight.
- Every merged item gets its device checks listed below under "Shipped since the last digest",
  most risky first: Kent has about 15 minutes for the whole build.
- This block expires with Saturday's build. The first run after it deletes the block and goes
  back to one item per run.

TestFlight builds: `.github/workflows/testflight.yml`. Runs Saturdays 13:17 UTC when app files
changed since the last EAS build, or on demand (Actions tab, or
`gh api -X POST repos/cktollette/yardwork/actions/workflows/testflight.yml/dispatches -f ref=main`).
It queues the build and exits; EAS submits to TestFlight itself. Batch native changes before a run.

1. Redesign phase 3: Log feed and Mow detail read view, edit form restyle. Build Header/Large
   here (Log is its first consumer). The Mow detail edit form already uses the new field rows,
   chips, and photo tiles from phase 2 inside its old layout and still says `(optional)` on two
   labels and has two non-ASCII strings; finish it here. The edit form also carries the `Job`
   chips and the leaf cleanup `Method` row (PR #103): keep them, and give a leaf cleanup its
   label in the Log feed and the read view (the Log card shows it as pills today).
2. Redesign phase 4: Statistics with the 12 week chart, Profile, location sheet, Lawn with LawnArt.
3. Season Recap card: one share card from stats we already derive (mows, hours, sq ft, longest
   streak), a slim slice of Year in Review. Prove, v1, M. Approved by Kent 2026-12-01, same
   priority rule. It is meant for January while turf is dormant, so do not let it slip past then.
   Tier follows the guardrail (celebration is Pro; base share card stays free). Build it on the redesigned share
   card (phase 5 can come first if January is not at risk).
4. Redesign phase 5: share card, Garage, equipment form, lawn drawing chrome.
5. Automated UI smoke flows so screenshots can go in the digest.
6. Log a past mow: a timer-free entry point on Home that reuses the manual path from
   unfinished-mow recovery. Track, v1, S. Approved by Kent 2026-12-01: build as soon as the items
   above are done. Entry point follows the redesigned Home; propose its placement in
   the PR.
7. Pre-emergent application + Season Opener. Approved by Kent 2026-12-03. Hard date: in TestFlight
   by mid-February (DFW window is about March 8 to 15, soil near 55 F), so pull it ahead of
   anything above that would make it miss.
   - Core (Track, v1, S): pre-emergent as a job type on the session record (product name, rate,
     watered in), counting toward the streak like leaf cleanup. Product-neutral: no store, no
     product list to maintain.
   - Season Opener (Prove, v1, M), Kent's ask: use it to pull people back for the year. Two parts
     only. (a) One local notification when the user's pre-emergent window opens, from a
     grass-type and region date window; the current weather endpoint has no soil temperature, so
     do not promise a soil-temp trigger. (b) Logging the first pre-emergent of the year marks the
     season open: a celebration moment, the streak restarts from there, and a "2027 season open"
     share card. No points, no leaderboard, no new badge system (Badges is v1.5).
   - `expo-notifications` is a native dependency, and the native batch it was meant to ride with
     has shipped. Batch it with the next native change, or let it take its own build. Its config
     plugin adds a push entitlement, so do not slip it into a build at the last minute. Flag the
     permission prompt in the digest as a device-only check.
   Sources: https://neilsperry.com/2026/02/timing-critical-with-pre-emergents/ -
   https://agrilifeextension.tamu.edu/library/landscaping/bermudagrass-home-lawn-management-calendar

Latest TestFlight build: 1.0.0 (17), queued 2026-12-03 with redesign phases 1 and 2. Build 16
(phase 1 only) was queued an hour earlier. Whether either landed is unverified from here:
https://expo.dev/accounts/cktollettes-team/projects/yardwork/submissions/601bc97a-41ff-4844-b56b-b8ddb747902a
Build 15 (2026-12-02) was confirmed in TestFlight by Kent; build 14 never landed.

Shipped since the last digest (merged 2026-12-03, NOT in a TestFlight build yet; the next
build is Saturday's, or run the workflow by hand):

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

1. Redesign follow-ups. The redesign is drawn and specified: `docs/design/redesign.md` and the
   Figma file https://www.figma.com/design/ozY93vYzJDWc5RFf2V29aY (pages `00 Components`,
   `03 Home states`, `04 App screens`). Kent approved all of it on 2026-12-02, including the two
   additions (the `Mow saved` step and the `Best pace yet` callout). Remaining design work, as
   the app track reaches each phase: draw the Mow detail edit form and the lawn drawing
   in-progress state if the build needs them, and answer spec questions in the spec, not in PRs.
   From the app track (PR #107): the tab bar blur shipped (`TAB_BAR_BLUR_INTENSITY` 60 as a
   starting value); the TabBar paragraph in the spec still describes the 96 percent phase 1
   pill. Update it.
   From the app track (PR #103): Save mow now has a `Mow` / `Leaf cleanup` chip pair in the
   summary card under the coverage line, and a leaf cleanup swaps `Height of cut` and `Tools`
   for a `Method` chip row. Neither is in the spec or the Figma file. Add them to
   `docs/design/redesign.md` (Save mow, Mow detail, Log card), or move them if the summary card
   is the wrong home.
   The December Figma file (LGL88AtvXehzHeBCOJeGJd) is superseded. Figma note: a paint bound to a
   color variable ignores paint opacity, so every tint is its own variable.
2. Site raster refresh (screenshots, og.png). Phase 1 is in build 17, but agent sessions cannot
   run the app to capture it: needs the UI smoke flows (App track item 5) or screenshots from
   Kent's phone. Blocked until one of those exists.
3. Standing rule: `site/trust.html` ("Your data") is the plain-language summary of
   `site/privacy.html` and reuses its sentences. Any PR that changes the policy changes the
   summary in the same PR, and the reverse.

## Recommended adds (for the digest)

- Dormant-season streak rule: a streak should not die because Bermuda went dormant. Track, v1, S.
  Leaf cleanup covers about six weeks; this covers the rest of winter.

- Analytics opt-out switch on Profile ("Share anonymous usage data", on by default). No pillar: it
  is a trust setting, not a mow feature, so it is listed here on purpose rather than slipped in.
  v1, S. Why: the new policy has to say deleting the app is the only way to stop collection, which
  is the weakest line in it for an audience that picks Klippa over store-owned apps.

- Crash symbolication: upload the Hermes source map for each build to PostHog so crash reports
  show file and line instead of a position in the minified bundle. No pillar (tooling). v1, S.
  Needs a PostHog personal API key stored as an EAS secret, which is a credential, so it needs
  Kent: it is listed here once and moves to Needs your call if he wants it.

## Proposed cuts (for the digest)

- Marketplace (v3) and Remote consulting (v3): both need payments between users, which the
  guardrails rule out. Move to Never.

## Needs your call

- (empty)

## Blocked on Kent (batched; handed over once, in the digest, with exact steps)

- Paid Apps Agreement (bank account and tax forms in App Store Connect > Business). Not needed
  yet. Needed before Pro is built, since in-app purchases do not load without it, and Apple can
  take a few days to process it.
- App Privacy answers in App Store Connect, when the analytics build ships (not before, the label
  must match the binary). Approved 2026-12-02 (D-093). Steps: App Store Connect > Klippa > App
  Privacy > Edit. Data types: Usage Data > Product Interaction, and Diagnostics > Crash Data. For
  each: purpose Analytics (Crash Data also App Functionality), linked to the user: No, used for
  tracking: No. Confirmed against what the app sends (PR for D-097, 2026-12-03): those two types
  cover every event. Add one more to be safe: Identifiers > Device ID, purpose Analytics, linked
  to the user: No, used for tracking: No. Reason: events carry a random per-install ID, and
  Apple's label counts an app-generated install ID as a device-level ID. Do NOT tick Location
  (GeoIP is off and no coordinate is sent), Contact Info, User Content, or Health and Fitness.
  When: after build 18 (Saturday 2026-12-05) is in TestFlight. TestFlight does not show the
  label, so this blocks nothing until App Store submission.

## Spend this month (limit: $50 without asking)

- December 2026: $0. EAS builds this month: 4 of 15 included iOS builds (build 14, 2026-12-01;
  builds 15 and 16, 2026-12-02; build 17, 2026-12-03). Plan per Kent's billing page on 2026-12-02: Expo Free, $0 a month, 15 iOS
  and 15 Android builds a month, low-priority build queue. Weekly builds use about 5 a month, so
  on-demand builds are free as long as the month stays under 15. Agent sessions cannot see the
  billing page; count builds here.
- Coming: Apple Developer Program membership is current through 2027-07-18 (Kent, 2026-12-02).
  Renewal is $99, over the standing limit, so it goes to Needs your call in June 2027.
