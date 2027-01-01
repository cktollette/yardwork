# Decisions

One line per decision: number, date, the call, reversibility. History before D-088 is in
`decisionlog.md` (frozen).

- **D-088** (2026-11-30): Agent sessions run the build loop end to end and merge on green CI plus
  independent review, with a weekly digest to Kent. Supersedes the plan gate (D-010), the
  explicit-go rule (D-060), and human-run pre-merge smoke tests. Reason: Kent has no build time;
  speed to market over process practice. Reversible: easy.
- **D-089** (2026-11-30): Admin tracking cut to the feature backlog only. Experience log, expense
  tracker, session close-outs, and the Notion Decision Log are retired. Reversible: easy.
- **D-090** (2026-11-30): Standing spend limit of $50 per month without asking; over that, Kent
  gets an immediate notification for sign-off. Build sessions run daily and work runs in two
  parallel tracks (app; site and design). Reversible: easy.
- **D-091** (2026-12-01): Home screen design calls (`docs/design/home.md`). One filled action on
  populated Home that swaps with the week (start a mow, then share it); cards are border-only and
  shadows stay on floating chrome; selected chips fill `primary`, not `greenLight`; new `track`
  token and a cool `border`; MOW button gets a `greenLight` ring. Reversible: easy.
- **D-092** (2026-12-02): In-app feedback is a prefilled email (`mailto:` to klippaapp@gmail.com)
  from a Profile row, not a form posting to a server. Reason: the live privacy policy says "We
  operate no servers" and "No email collection inside the app"; a feedback endpoint would need a policy change
  and a privacy label change, and email needs neither and no new dependency. Cost: agents read it
  only once the inbox is forwarded (Blocked on Kent), and a sender's own email address reaches
  us, which the policy's Contact section should say in one sentence (site track). Reversible: easy.
- **D-093** (2026-12-02): Kent approved first-party product analytics and crash reporting
  (PostHog) and the App Store privacy label moving from "Data Not Collected" to Usage Data
  (product interaction) and Diagnostics (crash data), not linked to identity, not used for
  tracking. Reverses the "No analytics. No crash reporting." stance; the privacy policy changes
  before the build ships. Data is still never sold. Reason: the one metric is unmeasurable
  without it. Reversible: easy (remove the SDK, restore the label).
- **D-094** (2026-12-02): Kent ruled the September Home design is the base (Figma
  ozY93vYzJDWc5RFf2V29aY, project doc `claude/phase2-home-design-handoff.md`): `#F4F4F5` ground
  with borderless white cards, last mow as the hero with the streak as a corner ring, floating
  translucent pill tab bar, raised MOW button retired. Supersedes D-091 where they conflict
  (white ground, bordered cards, streak-only hero, ink tab bar with a ringed MOW button). D-091
  was written without the September handoff, which was never logged in the repo. Kept from D-091:
  one filled action that swaps with the week, a status in every state, the `track` token, the
  gated sq ft stat. Reversible: costly once built (touches every screen).
- **D-095** (2026-12-02): Kent approved the full app redesign drawn on the September base
  (`docs/design/redesign.md`, Figma ozY93vYzJDWc5RFf2V29aY). Calls inside it: streak ring is
  binary; header wordmark flat `primary`; gradient is for celebration and the mark only; `SEASON`
  becomes `ALL TIME`; Mow is a tab screen; `Finalize` becomes `Finish`; durations read `42:18`;
  Mow detail is read-first; Log is a monthly feed; Statistics leads with a 12 week chart; LawnArt
  (striped zones) is the signature visual; new `Mow saved` step after save with a `Best pace
  yet` callout; tab icons redrawn. Replaces D-091. Reversible: costly once built.
- **D-096** (2026-12-03): A leaf cleanup is a job on the Mow record, not a new record type, and
  it is not a mow. It counts toward the week streak, hours, and distance; it stays out of the
  mow count, cadence averages, area mowed, sq ft/min, `Best pace yet`, average HOC, and
  most-used tool. Alternative rejected: count it as a mow everywhere, which is less code but
  lets a blower pass set a pace record and inflates mows logged, the one metric. Stored as an
  optional `job` (absent means mow) plus optional `leafMethods`, schema v16, additive. The job
  is chosen on Save mow and defaults to Mow every time (never seeded from the last session, so
  a mow cannot be mislabelled by default). Reversible: cheap (a read-time rule; stored data
  does not change).
- **D-097** (2026-12-03): Analytics and crash reports go to PostHog through a small first-party
  client for its public capture endpoint (`src/analytics`), not the `posthog-react-native` SDK.
  Alternative rejected: the SDK (5.0.0), which is less code to own and adds session ids and
  lifecycle events, but always loads remote config (the option to disable it is now a no-op), so
  project settings can switch on console-log capture, error autocapture, surveys, and replay from
  the server, and it attaches device properties by default. The privacy policy makes absolute
  promises (D-093), and with our own client every field sent is built by our code from an
  allowlist that unit tests check (event properties are typed per key; crash reports carry a
  known error type, bundle positions, and a message only for engine errors, scrubbed word by
  word). It also needs no native module. Cost: we own queueing and retry (about 300 lines),
  there are no PostHog session ids, and native-code crashes are not captured (the SDK would also
  need its native plugin for those). Sits behind `AnalyticsService`. Reversible: cheap (swap the
  implementation behind the interface).
- **D-098** (2026-12-03): Mow detail is two routes: `MowDetail` (the read view) and `MowEdit`
  (the form, pushed from `Edit`). Alternative rejected: one screen with a read/edit mode flag,
  which is one less route but keeps form state, pickers, and the patch logic mounted behind
  every read and makes back mean two things. The form's save and patch code moved unchanged.
  A delete pops both. Analytics now reports the route name `MowEdit` as a screen, which the
  policy already covers (route names only). Reversible: cheap.
- **D-099** (2026-12-04): Redesign phase 4, three choices where the spec was silent or its frame
  and text disagreed. (1) The 12 week chart counts every session, leaf cleanups included.
  Alternative rejected: mows only, which draws an empty week in the middle of a streak that a
  leaf cleanup kept alive (D-096). (2) HABITS gates: below 3 mows the card is one gate with the
  spec's hint (`Log N more mows to unlock averages`); frame 56:225's longer line also promised
  average HOC and most-used tool, which the third mow does not unlock unless three mows carry
  a height of cut or a tool. Past 3 mows each of those keeps its own progress gate.
  (3) The chart is flex views, not `react-native-svg` as the spec suggests: same picture, no
  width measuring, corner radii that do not stretch. Reversible: cheap, all three.
- **D-100** (2026-12-06, Kent): The card's third stat is activity-aware: a leaf cleanup shows
  bags where a mow shows sq ft, and bags is the leaf cleanup share card hero. Alternative
  rejected: adding steps and bags as extra stats on every card; steps and miles are one signal,
  and sq ft is the same number every leaf cleanup. Steps stay on Mow detail. Reversible: cheap.
  Added 2026-12-07: "bags" means at least one. A leaf cleanup saved with `0` bags (mulched in
  place) falls back to sq ft on the card; alternative rejected: showing `0 bags` as a headline
  stat. Mow detail still shows the recorded zero. One rule, `bagsFilled` in `src/mow/bags.ts`.
- **D-101** (2026-12-07, Kent): Marketplace and Remote consulting move from v3 to Never. Both
  need payments between users, which the guardrails rule out. Shown in the 2026-12-07 digest and
  cut the same day. Alternative rejected: keeping them parked at v3. Reversible: cheap.
- **D-102** (2026-12-07): Phase 5 spec, four choices the frames left open. (1) Lawn drawing:
  `Remove` leaves the screen, since zone delete already lives on the Lawn card and the top right
  belongs to the status pill. Alternative rejected: a fourth control on the map. (2) The `Draw`
  and `Edit points` toggles show state with the active-tab capsule, not a second filled button
  or an `: ON` suffix. (3) The photo share card has no tools line and its footer is in flow,
  which is what fixes the wordmark overlap. Alternative rejected: keeping tools and shrinking
  the wordmark. (4) LawnArt name tags anchor on the point farthest from the zone's edges and a
  tag that would overlap a larger zone's tag is dropped. Alternative rejected: bounding-box
  middle, which lands off the grass on an L. Reversible: cheap, all four.
- **D-103** (2026-12-08): Season Recap card. (1) The season is the calendar year in local time,
  offered Dec 1 to the end of Feb only. Alternative rejected: a rolling 12 months, which has no
  name to put on the card and never ends. (2) It ships to everyone with no gate while Pro does
  not exist, and is listed as a Pro feature for when Pro is designed. Alternative rejected:
  holding it until Pro, which misses January. (3) It reuses `MowShareCard` and its model, no
  photo variant. Reversible: cheap, all three.
- **D-104** (2026-12-09): Pre-emergent and Season Opener spec. (1) The reminder date comes from
  a USDA hardiness zone table (about a week before typical 55F soil), not grass type, since
  crabgrass sprouts on soil temperature whatever the turf. Alternative rejected: a state table,
  which is too coarse for Texas. (2) The opener is derived, never stored, so edits and deletes
  move it. (3) The permission ask lives in the one Home season row, from a tap, once a year.
  Alternative rejected: asking on launch or when the zone is saved. (4) Rate is a number plus
  a unit chip, not free text. Reversible: cheap, all four.
- **D-105** (2026-12-09): UI smoke screenshots run Maestro on a GitHub macOS runner (free on a
  public repo) against an EAS simulator development client reused by native fingerprint, with
  the JavaScript from Metro on the runner and a dev-only demo seed. Alternatives rejected: a
  release simulator build per run (one EAS build every run, the plan has 15 a month), building
  on the runner with xcodebuild (needs the secret Mapbox download token outside EAS), and Expo
  web screenshots (Mapbox and the native modules do not render). Reversible: cheap.
- **D-106** (2026-12-09): UI smoke no longer runs on pull requests, only on demand and Saturdays,
  with one retry of the Maestro flow. Every failed run emails Kent (agent pushes use his account),
  and iterating on the flow through a PR sent him 11 failure emails on 2026-12-09.
- **D-107** (2026-12-10): Usage data switch. Turning it off deletes the unsent queue and the
  install ID, so turning it back on cannot be joined to earlier events, and an unreadable
  setting fails closed (off). Alternative rejected: keeping the queue and ID for a quick
  re-enable. The switch lives in the feedback card, not a new Settings screen. Reversible: cheap.
- **D-108** (2026-12-10): Pre-emergent reminder, local only, with the push entitlement stripped
  (`plugins/withoutPushEntitlement.js`): no App ID capability change and no new provisioning
  profile. Alternative rejected: keeping the `aps-environment` entitlement that expo-notifications
  adds, which needs the Push Notifications capability and an account-side change. Once this year's
  opener exists or the open time has passed, the reminder moves to next year's open date rather
  than being cancelled outright, so a user who stops opening the app still gets it. A denied
  permission never shows the ask row again (iOS will not re-prompt, and the row never links to
  Settings); with no zone saved, the set-your-zone row shows Jan 1 to the end of February; the
  reminder rows hide once this year's opener exists. Reversible: cheap.
- **D-109** (2026-12-11): Weeks (streak, ring, chart) are cut at the user's local Monday 00:00,
  not Monday 00:00 UTC (approved by Kent 2026-12-07). Existing streaks can gain or lose a week on
  the day it ships. Tests run pinned to America/Chicago (`JEST_TZ` overrides). Alternative
  rejected: a fixed US Central cut, which is wrong for anyone outside it. Reversible: cheap.
- **D-110** (2026-12-11): Dormant-season streak rule. A week whose Thursday falls in December
  through March (local) is dormant: empty, it neither counts nor breaks a streak (current
  and longest); with a session, it counts as usual. Home's at-risk pill reads `Streak on hold for
  winter` in a dormant week. The season opener still restarts the current streak. Alternatives
  rejected: a window per hardiness zone or grass type (more inputs, and most users never set a
  zone); a free pass of N weeks a year (hard to explain); ending in February (Texas Bermuda greens
  up in April, after a mid-February pre-emergent opener). Northern Hemisphere only. Reversible:
  cheap (derived, nothing stored).
- **D-111** (2026-12-12): Crash symbolication keeps the app's own PostHog client (D-097) and adds
  the bundle's chunk id to each frame, read from the id the PostHog Metro serializer writes into
  the bundle (the same lookup the SDK does). Production EAS builds upload the Hermes map with the
  `posthog-react-native/expo` plugin, added in `app.config.js` only for the `production` profile
  with both `HOG_` variables set, because a failed upload fails the build. Alternatives rejected:
  switching to the PostHog SDK (undoes D-097's privacy scrubbing and adds autocapture to audit);
  an EAS post-build hook that uploads with failures ignored (has to rebuild the Hermes map
  composition the plugin already does, untested). Reversible: cheap (remove the plugin line).
- **D-112** (2026-12-13): Late wearable activity extends D-045. Besides the save-time reads (save,
  +2 min, +5 min), the app re-reads mows that ended 30 min to 7 days ago with no activity, at
  launch and on each foreground (at most every 15 min, 10 mows a pass), and attaches only when
  the mow still has none; the save-time capture now also never replaces. Still foreground only,
  no daemon, nothing persisted, never prompts for Health access. Alternatives rejected: a
  background fetch task (native change and battery cost for a cosmetic field); persisting a
  per-mow retry count (a storage change for little gain). Reversible: cheap.
- **D-113** (2026-12-14): Before photo and height of cut are asked for on the Mow tab while the
  timer runs (a card under the clock with a camera-only tile, the shared HOC stepper, and
  `Skip`), never as a sheet before `Start`. Alternative rejected: a pre-start sheet, which delays
  the clock and adds a tap to every mow. The photo is staged in the photo store at once so it
  survives a kill. Reversible: cheap.
- **D-114** (2026-12-14): Daily highs and lows for mow timing (App track item 11) come from
  Open-Meteo, not OpenWeather. Alternative rejected: OpenWeather's history needs the One Call
  3.0 subscription with a card on file, while Open-Meteo needs no key and is free for
  prototyping. A paid Open-Meteo plan is needed before an App Store launch (goes to Kent with
  the price). Reversible: cheap, the provider sits behind `DailyTemperatureService`.
- **D-115** (2026-12-15): Mow timing uses growth potential (PACE Turf), summed as "growing days"
  since the last mow, against the user's own median between mows; shown as one Home card. The
  count is free, the usual and the due date are Pro (all shown until Pro exists, as D-103).
  Alternatives rejected: plain GDD, which keeps rising in heat that stalls cool-season turf; a
  fixed threshold for everyone, which ignores how each person mows; also putting it on the Mow
  tab, which would say the same thing twice. Reversible: cheap (derived; one cache key).
- **D-116** (2026-12-15): Grass growth with a last mow older than the 92 days of weather counts
  from the oldest day there is and says `counting since` that day, instead of hiding the card
  until the next mow. Alternative rejected: a gated card in spring, the moment the count is
  most useful. Reversible: cheap (display only).
- **D-117** (2026-12-16): Smart checklists live only on the Before you mow card, at most 3 items
  (2 on a short phone), from five rules: raise the deck after a long gap, mow tall in heat for
  cool-season grass, wet clippings after rain, sharpen the blade every 20 mowing hours, change a
  gas mower's oil every 50. Checked ids are stored on the mow; recurring counts derive from them.
  Alternatives rejected: a fertilizer rule (the app logs no fertilizer, and the guardrails rule
  out a fertilizer store); a list on Mow saved (too late) or Home (reads as a to-do app).
  Reversible: cheap.
- **D-118** (2026-12-16): Where the Smart checklists spec is silent: the timer keeps each shown
  item's words (and the height it sets) so they never change mid-mow; rule 1 stays quiet with
  the deck already at 4.5; checking rule 1 or 2 never lowers a taller height set by hand; the
  recurring count includes the mow the item was checked on; rules 2 and 3 read the grass growth
  cache only when it was fetched today (the Mow tab never fetches), and rule 3 needs both days'
  amounts (today's is Open-Meteo's daily total, forecast included). Alternatives rejected:
  recomputing the copy on relaunch, fetching weather from the Mow tab. Reversible: cheap.
- **D-119** (2026-12-22, Kent): only a pre-emergent dated January to June (local time) can open
  the season (D-104). A later one, such as a September Poa annua pass, is an ordinary
  pre-emergent and never restarts the streak. Alternative rejected: the first pre-emergent of
  the calendar year, which turned a fall application into a September "season open".
  Reversible: cheap (derived, nothing stored).
- **D-120** (2026-12-22): The Monthly Yard Report covers only the previous calendar month (no
  archive), lives on Home from the 1st to the 10th until dismissed and on Statistics until the
  month ends, is derived on the fly (one dismissed key stored), and judges the 1/3 rule with
  growing days at 1.5x the usual, the same threshold as Smart checklists (D-117). Clippings
  compare short and long gaps over the 8 weeks to the month's end. The notification carries no
  numbers. Alternatives rejected: stored monthly snapshots (a restructure for an archive no one
  asked for), a height-growth model in inches (no data to fit it). Reversible: cheap.
- **D-121** (2026-12-23): Where the Yard Report spec is silent: two mows on the same day read
  `on the same day`; a mean gap under 1.5 days reads `daily` on the card; the Home card's line 3
  drops only the weather-based 1/3 rule line while the weather loads, so a scalp line still
  shows (and the card does not flicker from season to scalp); no lawn coordinate behaves as a
  failed fetch with nothing cached; a failed dismiss write says so in an Alert and keeps the
  card; a same-day pair has no growing days (it never counts as a 0 day gap in B, A, or C); on
  the 1st before 9:00 a sync keeps that morning's notification for last month; a height drop
  compares consecutive mows that set a height, skipping one that did not.
  Alternative rejected: falling to `Season so far` whenever the weather is not loaded,
  which hid the scalp line for every lawn with no grass type. Reversible: cheap.
- **D-122** (2026-12-23, Kent): Order after v1. v1 closes without community and launches free on the
  App Store; then v1.5 (sharing), v2 (community), then Pro. Community has no user-count gate: it
  ships when it is ready or when there is momentum to use. This lifts "Sequencing: users before
  backend" (D-017 in `decisionlog.md`). Alternative rejected: holding community until 50 people
  log mows three weeks running. Reversible: easy.
- **D-123** (2026-12-24): The Stories share card is a second canvas (1080 x 1920) for every
  existing share card, chosen with `Square` / `Story` pills on the share sheet and remembered on
  the device; all text sits inside y 250 to 1580 (Instagram's profile bar and reply field), the
  data column is pinned to the bottom of that band and the lawn art fills the space above it.
  One `card_shared` event (format, kind, photo) measures use. Alternatives rejected: a direct
  Instagram Stories button (needs a Meta app ID and gives nothing the share sheet does not), a
  separate Story-only design (two cards to keep in step). Reversible: cheap.
- **D-124** (2026-12-25): The camera overlay is Klippa's own camera for every `Take photo`,
  showing the last lawn photo at 35 percent over a fixed 1x 4:3 viewfinder (After takes this
  mow's Before when there is one), with a Ghost toggle and a review step. Alternatives rejected:
  a grid or horizon guide (does not bring you back to the same spot), keeping the system camera
  (it cannot draw an overlay). Needs `expo-camera`, a native build, batched. Reversible: cheap.
- **D-125** (2026-12-26, from slides Kent sent; figures checked against RevenueCat's State of
  Subscription Apps 2026): How Pro is offered when it is built. Freemium stays (launch free, Pro
  after community, two tiers); Pro is offered once in the first session, right after the first
  result, and can be dismissed; the annual trial is 30 days, about four weekly mows. Alternatives
  rejected: a hard paywall (medians 10.7% against 2.1% paying by day 35, but it ends the free users
  whose share cards bring people in, and there are no installs to test it on yet); a 3 or 7 day
  trial (too short for a weekly habit). Reversible: cheap until Pro ships. Detail: Notion
  "Monetization".
- **D-126** (2026-12-26, Kent): Basic Garage maintenance reminders (blades, oil, filters) move from
  Pro to free, so the affiliate links planned for them (v2) reach every user. The coach and the
  Lawn Album stay as reasons to pay. Alternative rejected: keeping reminders in Pro, which hides
  the links from most users. A plan change only; nothing is built yet. Reversible: cheap until Pro
  ships. The free/Pro line lives in Notion "Monetization".
- **D-127** (2026-12-26, Kent): Anonymized data is published, never sold: a yearly Klippa Lawn Report
  (top mower brands, average height of cut by grass type, how often people mow) that earns from a
  sponsor and affiliate links. About 1,000 people with gear logged first, so December 2027 at the
  earliest. Its own opt-in, apart from the usage data switch; never lawn outlines, Apple Health
  data, or a location finer than state; the privacy policy and Apple label change before anything
  is collected. Nothing changes for launch, since gear stays on the phone. Alternative rejected:
  selling grouped data or reports to brands, which would read as breaking "never sold".
  Reversible: easy until collection starts.
- **D-128** (2026-12-26, from a list of 19 rules Kent sent): Pro is sold monthly and yearly, with no
  weekly plan and no second offer when the paywall is closed. The yearly price may show its weekly
  equivalent ($0.77) only smaller than the $39.99 billed (Apple's rule), and a trial reminder goes
  out three days before the trial ends, because Apple needs a cancel at least a day ahead. Weekly
  rejected: people mow about once a week, so it is a charge per mow. Second offer
  rejected: it teaches people to wait for a discount and breaks "offered once" (D-125).
  Reversible: cheap until Pro ships.
- **D-129** (2026-12-26): The first-run flow is a full-screen modal on launch for an install with
  no sessions and no answer to the old lawn alert: goal, zone, grass type, trace, each skippable and
  left out when already answered, ending on square footage and the pre-emergent window with
  `Log your last mow` and a reminder ask. A grass type chosen before any zone exists is held and
  written to the first zone saved. The goal only orders the result. Alternatives rejected:
  inferring the zone from location (D-069), a swipe carousel (explains, sets nothing up),
  dropping the grass answer when the trace is skipped. Reversible: cheap.
- **D-130** (2026-12-26, Kent): When Pro ships, test a hard paywall. Half of new installs get a hard
  paywall with the 30-day trial, half get the free app with the one Pro offer (D-125). Compare
  revenue per download, and how many people are still mowing and sharing six weeks later. Anyone
  who installed before the test keeps free access either way. The launch stays free and nothing is
  built for this before it. The paywalled half is an exception to "Community is never paywalled"
  and "generation is free" for the length of the test only; keeping the hard paywall afterward
  needs Kent's yes. Alternatives rejected: a hard paywall at launch (Pro is not built, and the
  community needs people), freemium with no test (the 10.7% against 2.1% gap is too big to
  ignore). Reversible: easy, new installs only. Detail: Notion "Monetization".
- **D-131** (2026-12-27, Kent): Home gets a bolder look before launch: the user's own lawn photo, or the
  satellite map with the traced lawn, fills the top of Home, with large slanted numbers (Archivo
  Italic, bundled) that match the wordmark. Replaces the all-white-card Home of D-094 and D-095;
  other screens and the gradient rule stand. iPhone Home Screen and Lock Screen widgets in the same
  look are approved for right after the 2027-01-26 submission. Alternatives rejected: an illustrated
  lawn with stickers and lime (Kent: too "cartoony"), waiting until after launch. Spec:
  `docs/design/bold-home.md`. Reversible: cheap.
- **D-132** (2026-12-28, agent): When the 15-day forecast never reaches your usual, the Grass growth
  card reads `Next mow` / `2+ weeks` with your usual and no curve, the bold Home layout rather
  than the old count-and-bar layout. The spec only covers a known due date. Alternatives rejected:
  keeping the old layout for this one state (two looks for one card), and drawing a 15-day curve
  that never meets the usual (a long dotted line that says less than the words). Reversible: cheap.
- **D-133** (2026-12-29, Kent): v1 launches in the United States only. The app is built for US lawns
  (USDA zones, F, US grass types), and EU distribution needs trader status, which puts the
  seller's address on the EU listing (Kent's home address on an individual account). Alternatives
  rejected: all 175 countries, US plus the EU. Canada and the UK can follow after launch; the EU
  waits for a business address. Reversible: cheap.
- **D-134** (2026-12-29, Kent): The paid Open-Meteo key lives only in Cloudflare. The app asks
  `getklippa.com/api/weather/daily`, which validates four values, asks Open-Meteo, and caches the
  answer for an hour. No fallback to the free host in any build. Cost: Klippa's own server now receives
  the rounded coordinate and the IP address, and the privacy pages say so. Alternatives rejected:
  the key in the app as an `EXPO_PUBLIC_` variable (anyone can read it out of the build), user accounts
  or a fixed token in the app (a token that ships is as public as the key). Reversible: cheap.
- **D-135** (2026-12-29, design track): The Lawn Album is a view over the photos sessions already
  hold (two slots each), not new storage; it lives as a card on the Lawn tab, and its compare is one
  4:3 box with a drag divider (newer photo over older), not two photos side by side. Alternatives
  rejected: side-by-side tiles (each photo half as wide on a phone, so the change is hard to see);
  a separate album store (a second copy of every photo and a migration for no gain). Pro per D-126,
  ungated until Pro exists. Spec: `docs/design/lawn-album.md`.
- **D-136** (2026-12-30, design track): Community v2.0 is Sign in with Apple only, display name and
  handle as the only text others see, one-way follows, a `Mine | Following` switch on the Log tab
  (not a sixth tab, not Home), and posts that carry the job, day, duration, sq ft, height of cut,
  tools and bags only: no outline, location, weather, notes, Health numbers or photos. Four curated
  reactions. Photos in posts wait for v2.1, after a month of the report queue. Alternatives
  rejected: email and password accounts (passwords to secure and reset, and any third-party login
  would need a privacy-preserving option beside it under App Store 4.8 anyway); a Community tab (six tabs, and the Log already is the stream
  of mow cards); photos at launch (the hardest content to moderate, with one moderator). Spec:
  `docs/design/community.md`.
- **D-137** (2026-12-31, app track): Mid-edge points on a traced lawn: drag a handle at each edge's middle (Edit
  points on, closed ring) and the point is added on the first movement. Rejected: adding on a tap
  or on touch-down (a stray touch while panning would add a point, and Undo is off once the ring
  is closed); a long-press on the edge line (hidden, and Mapbox line hits are coarse); deleting a
  point by tap (not asked for; Redraw covers it).
- **D-138** (2026-12-31, app track): Show the stored active calories on Mow detail only, as a
  `cal` cell in the effort row (Apple Fitness's word for active kilocalories). Rejected: the Log
  card and the share card (their third stat is already the activity-aware one, D-100, and a
  fourth crowds them); a Stats average (a derived stat needs a gate and an unlock hint, so it
  waits for a spec); computing calories from body weight (Health already gives the number).
- **D-139** (2026-12-31, design track): Pattern planner is three kinds (stripes, checkerboard,
  diamonds) at four headings, drawn on the traced lawn, with a 0-90-45-135 rotation suggestion
  (`docs/design/pattern-planner.md`). Prototype PR first; the `Mow.pattern` field and the share
  card wait one digest cycle. Free. Rejected: per-zone patterns, custom angles, pass counts from
  deck width, and live mowing guidance (scope; none attach better to the mow than the pattern).
- **D-140** (2027-01-01, app track): The free OpenWeather key for the weather stamp stays in the
  app for v1. A leak costs stamps, not money. Rejected for now: moving it behind a getklippa.com
  route like the Open-Meteo key (D-134), because that needs a `functions/` route and a new
  Cloudflare rate limiting rule on Kent's account two weeks before the freeze. Revisit with the
  Community build or on abuse; the replacement is Open-Meteo's `current` block through our route.
- **D-141** (2027-01-01, design track): Badges are effort only (mows, week streak, hours, area,
  same HOC, season open) and derived from the log, not stored; the monthly challenge (Kent,
  2027-01-01) is "no gap over N counted days" with N by grass class and month, days paused when
  growth potential is under 0.1 or rain is 0.25 in or more, one 3-day ease a month, April to
  November (`docs/design/badges.md`). Ungated until Pro exists. Rejected: mow-count goals (push
  cutting more than the grass needs), rarity and date badges, points, a badge share card and
  challenge notifications (scope).
