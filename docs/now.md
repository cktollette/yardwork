# Now

The hand-off file between agent sessions. Each session works its own track from the top and
appends to the queues. The weekly digest session reports the queues to Kent, then clears what he
answered. Tracks run in parallel in separate daily sessions; stay inside your track's files.

## App track (files: `src/`, `App.tsx`, `app.json`, `eas.json`, `.github/`)

TestFlight builds: `.github/workflows/testflight.yml`. Runs Saturdays 13:17 UTC when app files
changed since the last EAS build, or on demand (Actions tab, or
`gh api -X POST repos/cktollette/yardwork/actions/workflows/testflight.yml/dispatches -f ref=main`).
It queues the build and exits; EAS submits to TestFlight itself. Batch native changes before a run.

1. Product analytics + crash reporting (PostHog). First-party only. BLOCKED on two things: the
   privacy policy update from the site track (site item 1; the live policy still says "No
   analytics. No crash reporting.") and the App Store privacy label change (see Needs your call).
   The event that matters: mow saved. Target: mows per active user per month becomes measurable.
2. Leaf cleanup as a job type on the session record (push sweeper, blower, mulching mower), counting
   toward the streak. Track, v1, S.
3. Implement the Home screen spec: `docs/design/home.md` (Figma linked there). JS only, no native
   or storage changes: hero streak on the ground with a status pill, one primary button that swaps
   between `Start a mow` and `Share last mow`, gated sq ft ring, new `track` token, cool `border`,
   MOW button ring, selected chips to `primary`. Flag it in the digest as a risky UI change (see
   the spec's device checklist). Then the queued native batch: build number in the feedback diagnostics line (needs
   `expo-application`), app icon wiring and splash flip to
   white. Fold in issue #74 if the instructions screen is touched.
4. Automated UI smoke flows so screenshots can go in the digest.
5. Log a past mow: a timer-free entry point on Home that reuses the manual path from
   unfinished-mow recovery. Track, v1, S. Approved by Kent 2026-12-01: build as soon as the items
   above are done.
6. Season Recap card: one share card from stats we already derive (mows, hours, sq ft, longest
   streak), a slim slice of Year in Review. Prove, v1, M. Approved by Kent 2026-12-01, same
   priority rule. It is meant for January while turf is dormant, so do not let it slip past then.
   Tier follows the guardrail (celebration is Pro; base share card stays free).

Shipped since the last digest (not yet in a TestFlight build until the next pipeline run):

- Send feedback row on Profile (D-092). Opens the user's mail app on a prefilled email to
  klippaapp@gmail.com with one diagnostics line (app version, iOS version). No server, no data
  collected in-app, JS only. Verified by types, unit tests, and CI only. Device check for Kent:
  tap Profile > Send feedback and confirm your mail app opens with the subject and the version
  line. If Mail has no account, iOS shows its own setup screen (expected). The "Could not open
  your mail app" alert only appears when Mail is deleted and no other default mail app is set.
  Known limit: the line carries the marketing version (1.0.0), not the build number, so builds
  are told apart by send date for now.

## Site and design track (files: `site/`, `functions/`, `docs/design/`, Figma)

1. Privacy policy update on the site covering first-party product analytics and crash reports,
   ready before the app track ships analytics. Keep the never-sold commitment.
   In the same edit, add one sentence to Contact: if you email us (including from the app's Send
   feedback row) we receive your email address and use it only to reply (D-092).
2. Privacy trust page on getklippa.com (backlog, v1, S).
3. Specs for the next screens, in this order: Save Mow, Mow Detail, Stats, Profile. Follow the
   format and the system decisions in `docs/design/home.md`; add frames to the same Figma file.
4. Site raster refresh (screenshots, og.png). Blocked until the new Home ships in the app.

## Recommended adds (for the digest)

- Dormant-season streak rule: a streak should not die because Bermuda went dormant. Track, v1, S.
  Leaf cleanup covers about six weeks; this covers the rest of winter.

Market scan 2026-12-01 (monthly). Forum and Reddit threads could not be read this run, so
nothing below rests on them.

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

## Proposed cuts (for the digest)

- Marketplace (v3) and Remote consulting (v3): both need payments between users, which the
  guardrails rule out. Move to Never.

## Needs your call

- App Store privacy label for analytics. Shipping PostHog (app track item 1) means the label
  changes from "Data Not Collected" to declaring Usage Data (product interaction) and Diagnostics
  (crash data), not linked to identity, not used for tracking. Yes or no. Without a yes, analytics
  stays unbuilt and the one metric stays unmeasurable.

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

- Make the feedback inbox readable by agent sessions. The in-app Send feedback row emails
  klippaapp@gmail.com. The Gmail connected to agent sessions shows no mail delivered to that
  address, so it looks like a different account, and feedback will sit unread by agents until one
  of these is done. Recommended: (1) sign in to klippaapp@gmail.com; (2) Settings > Forwarding and
  POP/IMAP > add your connected Gmail address as a forwarding address and confirm it; (3) create a
  filter for subject "Klippa feedback" that forwards to it. After that, the digest session can
  search `subject:"Klippa feedback"` and fold tester feedback into Recommended adds.

## Spend this month (limit: $50 without asking)

- December 2026: $0 known. EAS builds this month: 1 (build 14, 2026-12-01). Agent sessions cannot
  see the EAS plan or its billing; if the account is past its included builds, each build is billed.
