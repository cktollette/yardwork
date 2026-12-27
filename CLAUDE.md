# Klippa: operating manual for agent sessions

Klippa is a lawn care tracking + community iOS app ("Strava for mowing"), repo name `yardwork`.
Kent (owner) is hands-off as of 2026-11-30 (decision D-088). Agent sessions plan, design, build,
review, and merge on their own. Kent tests the TestFlight build about 15 minutes a week, answers
the weekly digest, and does marketing. Read this whole file before doing anything.

## Product guardrails (these do not change without Kent)

- **Primary object: the Mow.** Every feature creates, enriches, or celebrates a logged session.
  A feature that does not attach to a mow is a cut candidate.
- **Four pillars, each feature belongs to exactly one:** Track (log it), Guide (do it better),
  Community (people like me), Prove (quantify and celebrate).
- **The one metric:** mows logged per active user per month.
- **We are not:** a marketplace (no money between users, ever), a contractor CRM, a fertilizer
  store, a general social network (no free-text comments), or a gardening app.
- **Free vs Pro:** generation is free; interpretation and celebration are Pro. Two tiers only.
  Community is never paywalled. The base share card is free.
- **User data is never sold.** No home address is stored. Photo EXIF is stripped.
- **Target user:** the enthusiast homeowner who mows their own lawn. Use the vocabulary correctly
  (HOC, scalping, 1/3 rule, pre-emergent, PGR, GDD, reel low).

## The loop

1. **Pick** the top unblocked item from your track in `docs/now.md`. When that list runs short,
   refill it from the Feature Backlog (Notion "Feature Backlog" database; `docs/backlog.md` is a
   stale fallback). Check open GitHub issues touching the same files and fold small chores in.
2. **Build** on a short-lived branch (`feat/`, `fix/`, `chore/`, `docs/`). Conventional Commits.
   Tests ship with the change.
3. **Review.** Any PR that changes app code gets an independent review by a separate agent that
   did not write it, reading the diff cold against this file. Fix what it finds. Docs-only and
   CI-config-only PRs skip this step.
4. **Merge.** Squash-merge when the `ci` check is green and review is clean. Delete the branch.
   Do not wait for Kent.
5. **Record.** Flip the backlog row to Shipped. If a real choice between alternatives was made,
   add one line to `docs/decisions.md`. Nothing else is tracked.

## Needs Kent's yes before it happens

Prepare the work, put it in the digest under "Needs your call", and stop there:

- A migration that restructures or could lose stored user data (additive migrations are fine).
- Spending beyond the standing limit. Kent pre-approved up to $50 per calendar month in total
  (D-090). Inside the limit: spend, log it under "Spend this month" in `docs/now.md`, and report
  it in the digest. Anything that would push the month past $50 needs sign-off first: do not wait
  for Sunday, end the run with a short message that leads with the amount, what it buys, and what
  is blocked without it, so Kent gets a push notification.
- App Store submission (TestFlight builds are fine).
- Reversing a decision in `docs/decisionlog.md` or `docs/decisions.md`, or anything in
  "Product guardrails" above.
- Adding a feature that is not already in the backlog, and cutting or killing a backlog item.
  Both go in the digest for one cycle first.
- Anything touching accounts, credentials, domains, the trademark, or other people's access.

Batch Kent's tasks. Anything only he can do goes under "Blocked on Kent" in `docs/now.md` with
exact steps and is handed over once, in the digest. No mid-week pings except the over-limit
expense case above. Keep working on unblocked items in the meantime.

## Parallel tracks

Work runs in separate daily sessions that do not share files: the app track and the site and
design track, both listed in `docs/now.md`. Stay inside your track's files. `docs/now.md` is
shared, so keep edits to it small and rebase on `main` right before merging.

## Weekly digest (the only report)

Short enough to read on a phone in two minutes. Sections 3 to 5 come from the queues in
`docs/now.md`. Five sections, skip any that are empty:

1. **Shipped**: what is in the latest TestFlight build, with before/after screenshots when UI changed.
2. **Up next**: the next two or three backlog items.
3. **Recommended adds**: new ideas, each with pillar, version, effort, and one line of why.
4. **Proposed cuts**: what should go and why. Nothing is cut until it has appeared here once.
5. **Needs your call**: items from the approval list above.

## Design

Agent sessions own design. Kent does not review frames.

- Register: Strava first (confidence, restraint, data as celebration), The Grint second.
- Palette: primary `#2E5E43`, greenLight `#66B287`, ink `#2D2A32`, ground `#F4F4F5` with white
  cards (no borders, no shadows on cards). No warm neutrals.
- The gradient (`#2E5E43` to `#66B287`) is for celebration and the mark only (a full streak ring,
  splash, share card wordmark), never a control or a container.
- Tokens are surface-relative: dark chrome takes `greenLight`, light surfaces take `primary`.
  One token, one job. If a token is doing two jobs, split it.
- Outline pills carry information; filled pills mean chosen.
- All copy is ASCII-only. Separator is " - ".
- `docs/design/redesign.md` is the approved redesign spec (D-094, D-095) and the source of truth
  for every screen except Home, which follows `docs/design/bold-home.md` (D-130).
  `docs/design-audit.md` holds the older baseline findings.

## Engineering conventions that still hold

- Persistence goes through repository interfaces (`src/storage`, per-domain `repositories.ts`).
  All repositories serialize mutations through the write queue.
- External services sit behind a service interface (activity, weather, geocoding, photos).
- Every persisted key has a version envelope. Migrations are additive or explicitly restructuring
  and idempotent, and are chain-tested from the oldest supported version.
- Storage reads tolerate malformed elements (drop and dev-log), never throw. Failures are never silent.
- Timing is timestamp-based, never tick accumulation.
- Failed reads render `ErrorState` via `useAsyncResource`; failed writes use `Alert` with the form left open.
- Mapbox: never change a `ShapeSource` id across a state transition.
- Derived stats with a data dependency get a gate and an unlock hint, never a null.
- Any change to `app.json` plugins or native dependencies needs a new native build. Batch these.
- `eas-cli` is not a project dependency. Use `npx eas-cli`.

## Honest limits

- Agent sessions cannot run the iOS simulator or a physical device. Never claim something was
  verified on device. Say what was verified (types, unit tests, CI) and what was not.
- Two past bugs only appeared on a real phone (gestures, typography). Flag risky UI changes in
  the digest so Kent looks at them first.

## Where things live

| Thing | Place |
|---|---|
| What to do next, digest queues | `docs/now.md` (keep it current in every PR) |
| Feature backlog | Notion "Feature Backlog" database (source of truth) |
| Decisions, new | `docs/decisions.md`, one line each, numbered from D-088 |
| Decisions, history | `docs/decisionlog.md` (frozen; duplicate D-numbers exist, cite by title) |
| Chores and tech debt | GitHub issues labeled `chore` |
| Marketing site | `site/` and `functions/` (Cloudflare Pages, root is repo root) |
| Retired | Experience log, expense tracker, session close-outs, Notion Decision Log entries |
