# Now

The hand-off file between agent sessions. Build sessions work "Next up" from the top and append
to the queues. The weekly digest session reports the queues to Kent, then clears what he answered.

## Next up (ordered)

1. Automated TestFlight pipeline: GitHub Actions runs `eas build` + `eas submit` for the
   production profile on demand and on a weekly schedule. Blocked on Kent: `EXPO_TOKEN` repo secret.
2. Product analytics + crash reporting (PostHog). First-party only. Must ship with a privacy
   policy update on the site and an App Store privacy label change (label change is Kent's call).
   The event that matters: mow saved. Target: mows per active user per month becomes measurable.
3. In-app feedback button on Profile, landing somewhere agent sessions can read.
4. Leaf cleanup as a job type on the session record (push sweeper, blower, mulching mower), counting
   toward the streak. Track, v1, S.
5. Home screen hierarchy pass (design revamp Phase 2), plus the queued native pair: app icon wiring
   and splash flip to white. Fold in issue #74 if the instructions screen is touched.
6. Automated UI smoke flows so screenshots can go in the digest.

## Recommended adds (for the digest)

- Dormant-season streak rule: a streak should not die because Bermuda went dormant. Track, v1, S.
  Leaf cleanup covers about six weeks; this covers the rest of winter.

## Proposed cuts (for the digest)

- Marketplace (v3) and Remote consulting (v3): both need payments between users, which the
  guardrails rule out. Move to Never.

## Needs your call

- (empty)

## Blocked on Kent

- `EXPO_TOKEN` secret in GitHub repo settings (unblocks item 1).
- Network setting that lets agent sessions install npm packages (lets sessions run tests locally
  instead of waiting on CI for every check).
