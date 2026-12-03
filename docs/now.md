# Now

The hand-off file between agent sessions. Each session works its own track from the top and
appends to the queues. The weekly digest session reports the queues to Kent, then clears what he
answered. Tracks run in parallel in separate daily sessions; stay inside your track's files.

## App track (files: `src/`, `App.tsx`, `app.json`, `eas.json`, `.github/`)

TestFlight builds: `.github/workflows/testflight.yml`. Runs Saturdays 13:17 UTC when app files
changed since the last EAS build, or on demand (Actions tab, or
`gh api -X POST repos/cktollette/yardwork/actions/workflows/testflight.yml/dispatches -f ref=main`).
It queues the build and exits; EAS submits to TestFlight itself. Batch native changes before a run.

1. Product analytics + crash reporting (PostHog). First-party only. Kent approved it and the
   privacy label change on 2026-12-02 (D-093). UNBLOCKED: the privacy policy on getklippa.com now
   covers it (effective 2026-12-02). Scope approved: anonymous usage events and crash data, not
   linked to identity, not used for tracking, no name, email, address, or precise location. The
   event that matters: mow saved. Target: mows per active user per month becomes measurable.
   Native dependency, so batch it with the queued native work.
   The build must match what `site/privacy.html` now promises. If any of these cannot hold, change
   the policy first (site track), then ship:
   - Never call `identify`; the only ID is the SDK's random per-install anonymous ID. No IDFA, no
     App Tracking Transparency prompt.
   - Event properties are counts and categories only (job type, has photo, tool count). No free
     text, no photo data, no lawn geometry, no coordinates, no address or city.
   - GeoIP off in the SDK config, so no location is derived from IP. The project already discards
     client IPs (`anonymize_ips` on, checked 2026-12-02) and is US-hosted (`us.i.posthog.com`).
   - No session replay, no autocapture of touches or text. Explicit events and screen names only.
   - Device details sent are limited to model, iOS version, app version and build, language, and
     time zone.
   - Nothing from Apple Health (steps, distance, energy) in any event or crash report.
   - Crash reports carry no logged content: no notes text, no file paths with photo names, no
     coordinates in error messages. Scrub before send.
   - The policy says build 1.0.0 (15) and earlier send nothing, which stays true on its own.
2. Leaf cleanup as a job type on the session record (push sweeper, blower, mulching mower), counting
   toward the streak. Track, v1, S.
3. ON HOLD, do not build: Home screen. Kent ruled on 2026-12-02 that the September design is the
   base (D-094), not `docs/design/home.md` as written on 2026-12-01. That spec contradicts the
   design Kent and the review council accepted in September and must not be implemented. The
   design track is redrawing Home in all states in the September Figma file and will rewrite the
   spec; this item reopens when the spec says "ready to build" again. Expect it to stop being JS
   only: the floating pill tab bar needs `expo-blur`, so it batches with the queued native work
   (build number in the feedback diagnostics line via `expo-application`, app icon wiring, splash
   flip, whose target becomes `#F4F4F5`). Fold in issue #74 if the instructions screen is touched.
4. Automated UI smoke flows so screenshots can go in the digest.
5. Log a past mow: a timer-free entry point on Home that reuses the manual path from
   unfinished-mow recovery. Track, v1, S. Approved by Kent 2026-12-01: build as soon as the items
   above are done.
6. Season Recap card: one share card from stats we already derive (mows, hours, sq ft, longest
   streak), a slim slice of Year in Review. Prove, v1, M. Approved by Kent 2026-12-01, same
   priority rule. It is meant for January while turf is dormant, so do not let it slip past then.
   Tier follows the guardrail (celebration is Pro; base share card stays free).

Latest TestFlight build: 1.0.0 (15), cut 2026-12-02. Kent confirmed the EAS submission finished
and the build is in TestFlight, so the pipeline works end to end now that the Free Apps agreement
is accepted. Build 14 never landed.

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

1. Privacy trust page on getklippa.com (backlog, v1, S). Plain-language summary that links to the
   policy; reuse the wording in `site/privacy.html` so the two never disagree.
2. Home, redrawn on the September base (D-094). Source of truth for the accepted design: the
   project doc `claude/phase2-home-design-handoff.md` and the Figma file
   https://www.figma.com/design/ozY93vYzJDWc5RFf2V29aY (accepted frame: node 21:114; pill tab
   bar: 40:2). Read the handoff's "Explicitly rejected" list before drawing anything. Draw all
   seven states there (mowed this week, streak at risk, streak lapsed, no lawn drawn, mow in
   progress, empty, error), keeping from the 2026-12-01 spec only what fits on top: a status in
   every state, the primary button swapping to `Share last mow` once the week is mowed, the gated
   sq ft stat with an unlock hint, and the empty, error, and in-progress states. Settle the open
   items in the handoff (header mark flat or gradient, streak ring denominator, tab order, icon
   pass, gradient scope rule). Then rewrite `docs/design/home.md` to match and lift the hold on
   app track item 3. The December Figma file (LGL88AtvXehzHeBCOJeGJd) is reference only.
   Status 2026-12-02 (live session with Kent, who reviewed the Home states and said keep going):
   - Drawn in the September file. Page `03 Home states`: Home in all seven states (section node
     50:478). Page `04 App screens`: Mow record screen (ready, mowing, paused), Save mow, Mow
     detail, Log (feed and empty), Statistics (populated and new-user gated), Profile, Lawn (drawn
     and empty), in sections 56:498, 56:499, 56:500. Page `00 Components`: TabBar variant set,
     Header/Wordmark, Header/Title, Header/Large, Button/Primary, Secondary, Text.
   - New Figma color variables: `ground` #F4F4F5 (the code token `background` takes this value),
     `track` #D9D9DA, `hairlineOnSurface` #E2E1E2, `hairlineOnGround` #D9D9DA, `primaryTint`
     #EAEFEC, `outline` #D1D0D2, `lawnFill` #B9C7C0. A paint bound to a color variable ignores
     paint opacity in Figma, so tints are their own variables.
   - Calls made on Home, shown to Kent, not objected to: streak ring is binary (full gradient ring
     when the week is mowed, empty track when not), header wordmark is flat `primary`, `SEASON`
     relabeled `ALL TIME`, tab order unchanged. Gradient rule: celebration only, never controls
     or containers.
   - Approved by Kent 2026-12-02 ("they all look great"): Mow is a tab screen, not a pushed
     Timer; while mowing the only control is Pause, and paused shows Resume and Finish
     ("Finalize" renamed "Finish", idle "Stats" link dropped); Mow detail opens as a read view
     with Edit in the header and `Share mow` as the one filled action; Log groups by month and
     each card shows time, sq ft, miles; durations read `42:18` under an hour; the last-12-weeks
     bar chart on Statistics; the lawn outline preview on Lawn and Profile. He also asked for more
     creative latitude from here on.
   - Round two, drawn the same day, not yet reviewed by Kent. Page `04 App screens` sections
     `4 Celebrate and share` (58:316) and `5 Garage, lawn drawing, first mow` (59:418):
     a `LawnArt` component (zones filled with mowing stripes, the app's answer to a route map),
     used on Lawn, on Mow detail when there is no photo, and on the share card; a `Mow saved`
     celebration screen after save (large gradient streak ring, a `Best pace yet` pill when this
     mow beats the user's best sq ft/min, `Share mow` and `Done`); a redrawn 1080 share card;
     Garage; the lawn drawing screen with floating white controls; the first-mow sheet. Tab bar
     icons redrawn by hand (striped disc for Mow, stacked cards for Log); Figma's paid icon
     generator was not used. Home states now use TabBar instances.
   - Needs Kent's yes before the spec: `Mow saved` is a new step in the save flow (today save
     lands on Log), and `Best pace yet` is a new callout from data the share card already computes.
   - Still to do: Equipment form, Location sheet, share card photo variant, then the spec rewrite
     (Home first, then one spec per screen in the `docs/design/home.md` format).
3. Specs for the next screens, in this order: Save Mow, Mow Detail, Stats, Profile. Wait for the
   rewritten Home spec; they inherit its ground, card, and tab bar decisions.
4. Site raster refresh (screenshots, og.png). Blocked until the new Home ships in the app.

## Recommended adds (for the digest)

- Dormant-season streak rule: a streak should not die because Bermuda went dormant. Track, v1, S.
  Leaf cleanup covers about six weeks; this covers the rest of winter.

- Analytics opt-out switch on Profile ("Share anonymous usage data", on by default). No pillar: it
  is a trust setting, not a mow feature, so it is listed here on purpose rather than slipped in.
  v1, S. Why: the new policy has to say deleting the app is the only way to stop collection, which
  is the weakest line in it for an audience that picks Klippa over store-owned apps.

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

- (empty)

## Blocked on Kent (batched; handed over once, in the digest, with exact steps)

- Paid Apps Agreement (bank account and tax forms in App Store Connect > Business). Not needed
  yet. Needed before Pro is built, since in-app purchases do not load without it, and Apple can
  take a few days to process it.
- App Privacy answers in App Store Connect, when the analytics build ships (not before, the label
  must match the binary). Approved 2026-12-02 (D-093). Steps: App Store Connect > Klippa > App
  Privacy > Edit. Data types: Usage Data > Product Interaction, and Diagnostics > Crash Data. For
  each: purpose Analytics (Crash Data also App Functionality), linked to the user: No, used for
  tracking: No. The session that ships analytics confirms these against what the SDK sends.

## Spend this month (limit: $50 without asking)

- December 2026: $0. EAS builds this month: 2 of 15 included iOS builds (build 14, 2026-12-01;
  build 15, 2026-12-02). Plan per Kent's billing page on 2026-12-02: Expo Free, $0 a month, 15 iOS
  and 15 Android builds a month, low-priority build queue. Weekly builds use about 5 a month, so
  on-demand builds are free as long as the month stays under 15. Agent sessions cannot see the
  billing page; count builds here.
- Coming: Apple Developer Program membership is current through 2027-07-18 (Kent, 2026-12-02).
  Renewal is $99, over the standing limit, so it goes to Needs your call in June 2027.
