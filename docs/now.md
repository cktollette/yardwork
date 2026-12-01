# Now

The hand-off file between agent sessions. Each session works its own track from the top and
appends to the queues. The weekly digest session reports the queues to Kent, then clears what he
answered. Tracks run in parallel in separate daily sessions; stay inside your track's files.

## App track (files: `src/`, `App.tsx`, `app.json`, `eas.json`, `.github/`)

TestFlight builds: `.github/workflows/testflight.yml`. Runs Saturdays 13:17 UTC when app files
changed since the last EAS build, or on demand (Actions tab, or
`gh api -X POST repos/cktollette/yardwork/actions/workflows/testflight.yml/dispatches -f ref=main`).
It queues the build and exits; EAS submits to TestFlight itself. Batch native changes before a run.

1. Product analytics + crash reporting (PostHog). First-party only. Needs the privacy policy
   update from the site track and an App Store privacy label change (label change is Kent's call).
   The event that matters: mow saved. Target: mows per active user per month becomes measurable.
2. In-app feedback button on Profile, landing somewhere agent sessions can read.
3. Leaf cleanup as a job type on the session record (push sweeper, blower, mulching mower), counting
   toward the streak. Track, v1, S.
4. Implement the Home screen spec from the design track once it lands in `docs/design/`, plus the
   queued native pair: app icon wiring and splash flip to white. Fold in issue #74 if the
   instructions screen is touched.
5. Automated UI smoke flows so screenshots can go in the digest.

## Site and design track (files: `site/`, `functions/`, `docs/design/`, Figma)

1. Home screen hierarchy pass: produce the spec the app track will build. Inputs are
   `docs/design-audit.md` and the Design section of `CLAUDE.md`. Output is `docs/design/home.md`
   (layout, hierarchy, tokens, states, copy) plus Figma frames if the Figma connector is available.
   Open questions from September: a dominant celebratory action on populated Home, card elevation
   on white (shadow vs border weight), selected-chip fill, ring number size, StatRing empty-track
   visibility on white, the MOW button ring.
2. Privacy policy update on the site covering first-party product analytics and crash reports,
   ready before the app track ships analytics. Keep the never-sold commitment.
3. Privacy trust page on getklippa.com (backlog, v1, S).
4. Specs for the next screens after Home, in this order: Save Mow, Mow Detail, Stats, Profile.
5. Site raster refresh (screenshots, og.png). Blocked until the new Home ships in the app.

## Recommended adds (for the digest)

- Dormant-season streak rule: a streak should not die because Bermuda went dormant. Track, v1, S.
  Leaf cleanup covers about six weeks; this covers the rest of winter.

Market scan 2026-12-01 (monthly). Forum and Reddit threads could not be read this run, so
nothing below rests on them.

- Log a past mow: a timer-free entry point on Home that reuses the manual path from unfinished-mow
  recovery. Track, v1, S. Why: lost and undatable entries are the top complaint in Yard Mastery
  reviews, and Strava says 78% of its users now record phone-only and just made start-and-save work
  offline; a mow we fail to capture is a mow not logged. Today the only manual path is the recovery
  prompt (checked by grep, not on device).
  Sources: https://apps.apple.com/us/app/yard-mastery-lawn-care-app/id1502311686?see-all=reviews -
  https://the5krunner.com/2026/12/01/quick-read-strava-year-in-sport/ -
  https://9to5mac.com/2026/10/22/strava-revamps-route-discovery-with-smarter-search-offline-improvements-more/
- Pre-emergent application as a job type on the session record (product name, rate, watered in),
  counting toward the streak like leaf cleanup. Track, v1, S. Must be in TestFlight by mid-February.
  Why: DFW Bermuda and Zoysia are dormant through January (no mowing, irrigation, or fertilizer), and
  the first job of 2027 is the spring pre-emergent around March 8 to 15, when soil nears 55 F. It is
  the smallest slice of Treatment calendar (v1, L) and stays product-neutral where Sunday (free app
  since July, plans from $110 a year) and Yard Mastery route users to their own stores. No store, no
  product list to maintain.
  Sources: https://neilsperry.com/2026/02/timing-critical-with-pre-emergents/ -
  https://agrilifeextension.tamu.edu/library/landscaping/bermudagrass-home-lawn-management-calendar -
  https://www.getsunday.com/shed/sunday-way/introducing-the-new-sunday-app
- Season Recap card: pull a slim slice of Year in Review (v1.5, L) forward. One share card built from
  stats we already derive (mows, hours, sq ft, longest streak), offered in January while turf is
  dormant. Prove, v1, M. Tier follows the guardrail (celebration is Pro; base share card stays free).
  Why: Year in Review was pencilled for a November ship and missed it; The Grint shipped an always-on
  Highlights view in September, and Strava's personal recap is reported subscriber-only since 2025
  (secondhand source), so the pattern is proven as a paid celebration.
  Sources: https://thegrint.com/range/subcategory/app-updates -
  https://www.runandgrow.com/blog/strava-year-in-sport

## Proposed cuts (for the digest)

- Marketplace (v3) and Remote consulting (v3): both need payments between users, which the
  guardrails rule out. Move to Never.

## Needs your call

- (empty)

## Blocked on Kent (batched; handed over once, in the digest, with exact steps)

- Apple agreement needs accepting. The first pipeline run (2026-12-01) queued build 14 and
  scheduled its TestFlight submission, but Apple answered 403 "A required agreement is missing or
  has expired" during TestFlight group setup. Build 14 may not reach TestFlight until this is done.
  Steps: (1) sign in at developer.apple.com/account as the Account Holder and accept any pending
  Program License Agreement banner; (2) in App Store Connect open Business (Agreements) and accept
  anything pending; (3) check TestFlight for build 14. If it is not there an hour later, re-run
  Actions > TestFlight > Run workflow. Agent sessions cannot see EAS or App Store Connect, so the
  outcome of the build 14 submission is unverified:
  https://expo.dev/accounts/cktollettes-team/projects/yardwork/submissions/a0935c36-24b2-415d-a27c-c09f04b7a57e

## Spend this month (limit: $50 without asking)

- December 2026: $0 known. EAS builds this month: 1 (build 14, 2026-12-01). Agent sessions cannot
  see the EAS plan or its billing; if the account is past its included builds, each build is billed.
