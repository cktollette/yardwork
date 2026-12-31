# Community spec (v2.0)

Status: ready to build (design track, 2026-12-30). This is for App track item 22. The build starts
once v1 is submitted (2027-01-26), behind a switch that is off in store builds, and ships when it
is ready (D-122).

Backlog rows this covers:
- "Activity Feed (friend's mow cards)"
- "Lawn Journals feed" (every mow posts a card)
- "Reactions (no free-text)"
- the accounts, following and moderation work those rows need

The redesign spec (`docs/design/redesign.md`) applies: its tokens, components and rules. There
are no new color tokens. There are no Figma frames: every screen is built from Card, StatRow,
Pill, Chip, SegmentedControl, ListRow, Sheet and ErrorState.

Decision: D-136.

What it is: people who mow their own lawns follow each other and see each other's mows. A mow
you save becomes a card in your followers' feed. They answer it with one of four reactions. That
is all of v2.0.

Every card is a mow (the primary object), and the pillar is Community. Community is never
paywalled.

What it is not (v2.0), and why:
- **No free-text anywhere** other people can read except a display name and handle (D-001):
  no comments, no captions, no bios, no DMs. Notes on a mow never leave the phone.
- **No photos in the feed.** Photos are the riskiest content to moderate, and moderation
  tooling comes first. Photos in posts are v2.1, after the report queue below has run for a
  month.
- **No lawn outline, map, address, zone, city or weather** shown to anyone. All of these
  locate a home. Weather plus a date narrows a region, so it stays off too.
- **No Apple Health numbers** (steps, miles, energy) leave the phone. Health data needs
  consent of its own under Apple 5.1.3, and the card does not need it.
- **No push notifications** (D-108 stripped the push entitlement; it stays stripped).
- **No leaderboards, Explore feed, Lawn of the Month, live mows or badges.** Each is a later
  backlog row, held until there is density.

## 1. What leaves the phone

Nothing leaves the phone until the user joins. Signed out, Klippa works exactly as v1.

Once the user joins, these are stored on the server (Supabase, US region):

| Data | Why | Seen by |
|---|---|---|
| Sign in with Apple user id (opaque) | the account | nobody (server only) |
| Display name (1 to 30 characters) and handle (3 to 20, `a-z 0-9 _`) | who you are in the feed | anyone signed in |
| Follows, blocks | the graph | follows: the two people; blocks: only the blocker |
| Posts: one per posted session (below) | the feed | the poster's followers |
| Reactions | the feed | the poster and anyone who can see the post |
| Reports | moderation | the moderator only |

A post carries only these fields:
- the server id of the session (not the local id)
- the job (`mow`, `leaf_cleanup`, `pre_emergent`)
- the local calendar day it started (a date, no time of day, so a routine cannot be read off it)
- duration in whole minutes
- area mowed in sq ft
- height of cut
- the tools used
- the bag count

A field the mow does not have is left out. The post does not carry:
- the start time, the location, the zones or their outlines
- the weather, notes, photos or Health numbers
- equipment brands
- anything about the property

Sign in with Apple asks only for the name scope, never the email scope, so no email reaches
Klippa. Only the opaque user id is kept.

## 2. Joining (accounts)

**Where:** a `Community` card on the Profile tab, above the Statistics row.
- Signed out: the eyebrow `COMMUNITY`. Under it, 15 `ink`: `See the mows of people you follow,
  and share yours.` Then a Primary button, `Join the community`.
- Signed in: one ListRow, title `Community` and subtitle `@kentmows - 12 following`. It opens
  Community settings (section 7).

**Join flow**, a Sheet over Profile, three steps:

1. **Sign in.** Title `Join the community` (`sheetTitle`). Body, 15 `ink`, as three short
   lines:
   - `Your mows show to people who follow you.`
   - `Your lawn, location, notes and photos never do.`
   - `Your log stays on your iPhone either way.`

   Then Apple's own `Sign in with Apple` button (black, full width, 50 tall), then the text
   button `Not now`. Sign in with Apple is the only sign-in, so there are no passwords and no
   email.
   - **Failure:** Alert `Could not sign in` / `Please try again.` The sheet stays open.
   - **Cancel** in Apple's sheet returns here silently.

2. **Name.** Title `What should people call you?`
   - Two fields on `background` fills, each under an eyebrow: `NAME` (prefilled with the given
     name Apple returns, if any) and `HANDLE` (prefilled with a suggestion from the name,
     lowercase, with a `@` prefix shown outside the field).
   - Handle rules: 3 to 20 characters, `a-z 0-9 _`. The check runs as you type, 400 ms after
     the last key. Under the field, in 13:
     - `Taken` in `destructive`
     - `Not allowed` in `destructive` (blocklist, section 6)
     - `Available` in `primary`
   - Name rules: 1 to 30 characters, trimmed. A name on the blocklist reads `Not allowed`.
   - Primary `Continue`, disabled until both fields are valid.
   - **Failure to save:** Alert `Could not save your name` / `Please try again.` The sheet
     stays open.

3. **Posting.** Title `Post your mows?`
   - Body: `New mows you save show to your followers. You can turn any mow off when you save it.`
   - A switch row, `Post new mows automatically`, on by default.
   - Primary `Done`.
   - Past mows are not posted. The feed starts today, so there is no backfill and no
     surprise.

**Done** lands on Log with `Following` selected (section 4), which shows Find people when the
user follows nobody yet.

## 3. Find people

Route `FindPeople`, Header/Title `Find people`. It is reached from the Following empty state and
from Community settings.
- **Search field** at the top on a `background` fill, placeholder `Search by name or @handle`.
  It searches name prefix and handle prefix, case-insensitive, after 2 characters, 300 ms
  debounce, 20 results.
- **Each result** is a row on a white card:
  - the initials avatar (a 40 circle, `primaryTint` fill, `primary` 15 semibold initials)
  - name in 17 semibold `ink` and `@handle` in 13 `textSecondary`
  - at the right, a button:
    - not followed: `Follow`, a small Primary, height 32, padding 14
    - followed: `Following`, a small Secondary
  - Tap the row to open the person's profile.
- **Invite**, under the results (or alone before a search): a Secondary button `Invite a
  friend`. It opens the share sheet with `I log my mows on Klippa. Follow me: @kentmows -
  https://getklippa.com`. There is no deep link in v2.0; the handle is enough to search.
- **States:**
  - no results: `No one by that name yet.` in 15 `textSecondary`
  - failed search: inline `Could not search. Check your connection.` with a `Retry` text button
- Blocked people never appear, either way.

## 4. The feed (Log tab)

The Log tab gets a SegmentedControl under its Large header: `Mine` | `Following`.
- **Where it shows:** only when the community switch is on. Signed out, the control still
  shows, so the community can be found.
- **Default:** `Mine`, which is today's Log, unchanged. The choice is remembered per device.
- Why Log and not a new tab or Home: Log is already the stream of mow cards. Strava keeps
  "You" and "Following" the same way. The tab bar stays at five, and Home stays with
  `bold-home.md`.

**Following, signed out:** a Card with the eyebrow `COMMUNITY`, the joining line from section
2, and a Primary `Join the community`.

**Following, signed in, following nobody:** a Card, `Follow a few people and their mows show up
here.`, then a Primary `Find people`.

**Following, with posts:** a list of post cards, newest first by posted time. It pages 20 at a
time with infinite scroll. Pull to refresh. It refreshes on focus at most once a minute.

**The post card**, a Card on the ground, 12 between cards:
1. **Header row:**
   - the 40 initials avatar
   - the name in 15 semibold `ink`
   - under the name, 13 `textSecondary`: `Mowed - Saturday`. Leaf cleanup reads `Leaf
     cleanup - Saturday`, pre-emergent reads `Pre-emergent down - Saturday`. Within 6 days it
     is the weekday; older, `Dec 12`; another year, `Dec 12, 2026`.
   - the right side holds a 24 `...` button (label `More`), which opens the post sheet
     (section 6)
   - tap the avatar or name to open the profile
2. **Hero number**, 16 below: the duration in `feedValue` 20 bold `ink` (`43 min`, `1 hr 12
   min`) with the eyebrow `MOW TIME` above it (`LEAF CLEANUP TIME`, or `APPLIED` with no
   duration for a pre-emergent).
3. **StatRow**, 12 below, with the cells that exist: sq ft (`formatThousands`), height of cut
   (`3"`), bags. A pre-emergent has no StatRow.
4. **Tools** as outline Pills, 12 below, wrapped.
5. **Reactions row**, 16 below, under a `hairlineOnSurface` rule with 12 above it (section 5).

The cards have no lawn art. The share card's art is drawn from the outline, and the outline does
not leave the phone. This is the guardrail working, not a missing feature.

**Errors:**
- first load fails: ErrorState in place of the list, with `Retry`
- a page after the first fails: a footer row, `Could not load more.`, with a `Retry` text button
- offline: as a failed load
- the Mine segment never depends on the network

## 5. Reactions

There are four curated reactions and no free text (D-001). The words are lawn words:

| Key | Label |
|---|---|
| `clean_cut` | `Clean cut` |
| `nice_stripes` | `Nice stripes` |
| `big_job` | `Big job` |
| `respect` | `Respect` |

**Row on a card** (left to right):
- The total count and the top label. Read as text: `Clean cut and 6 more`, `Respect`, or
  nothing when there are none.
  - 13 `textSecondary`, tappable when there is a count. It opens the reactions sheet: who
    reacted and with what, as rows of avatar, name and label.
- At the right, the `React` button, 15 medium `primary` text.
  - If you already reacted, it shows your label in a filled `primary` pill with white 13
    semibold text. Filled means chosen.
  - Tap it to open a small row of four outline Chips above it.
  - Tap a chip to set yours. Tap your current chip to remove it.
  - One reaction per person per post. The update is optimistic.
  - **On failure:** revert, and Alert `Could not save your reaction` / `Please try again.`

You cannot react to your own post. The `React` button is hidden on your own cards.

## 6. Safety: filtering, reporting, blocking (App Store 1.2)

**Filtering:** names and handles are the only text anyone else can see. Both are checked against
a blocklist on the server at save and reject with `Not allowed`.
- The blocklist is a profanity and slur list plus reserved words: `klippa`, `admin`, `support`,
  `official`.
- The check is enforced by a database constraint, not only the app.

**The post sheet** (the `...` on a card) and the **profile sheet** (`...` on a profile), as a
Sheet with rows:
- on someone else's: `Report`, `Block @handle`, `Cancel`
- on your own post: `Stop showing this mow` (unposts it; the mow stays in your log), `Cancel`

**Report:** a Sheet titled `Report @handle`, with one chip per reason and no free text:
- `Offensive name`
- `Spam or fake account`
- `Something else`

Primary `Send report`. Then the Alert `Report sent` / `Thanks. We will look at it within 24
hours.`
- A report stores who, what, which reason and when.
- It emails `klippaapp@gmail.com` through a server function, with the reported name and
  handle, the reason, and a one-tap hide link for the moderator. The email has no reporter
  identity beyond an id.
- 3 reports from different people hide the profile from search and feeds automatically until
  reviewed.
- **Failure:** Alert `Could not send the report` / `Please try again.`

**Block:** a confirm Alert, `Block @handle?` / `They will not see your mows or find you, and
you will not see theirs. They are not told.`, with `Block` (destructive) and `Cancel`.
- Blocking removes any follow in both directions and hides both people from each other
  everywhere: search, feeds, reaction lists.
- Unblock from Community settings > Blocked.

**Moderator:** for now, Kent, from the report email. A hide is a server flag. Restoring it is
Kent's call. The 24 hour promise is the one Apple expects, and it is the reason photos wait for
v2.1.

## 7. Community settings

Route `CommunitySettings`, Header/Title `Community`, rows on white cards.

**Card 1, profile:**
- the avatar with the name and `@handle`
- `Edit name` (opens step 2 of the join sheet, prefilled)
- `View my profile`

**Card 2, posting:**
- the switch `Post new mows automatically`
- under it, 13 `textSecondary`: `Turn a single mow off on the Save screen.`

**Card 3, people:**
- `Following` (count, opens a list)
- `Followers` (count, opens a list; each row has `...` > `Remove follower` or `Block`)
- `Find people`
- `Blocked` (count, opens a list with `Unblock` per row)

**Card 4, account:**
- `Sign out`: confirm Alert `Sign out of the community?` / `Your log stays on this iPhone.`
- `Delete account` in `destructive`: confirm Alert `Delete your community account?` /
  `Your name, posts, follows and reactions are deleted from our server now. Your log on this
  iPhone is not touched.`, with `Delete` (destructive) and `Cancel`.
  - It deletes server-side in one request (App Store 5.1.1(v)) and returns to Profile signed
    out.
  - **Failure:** Alert `Could not delete your account` / `Please try again. If it keeps
    failing, email klippaapp@gmail.com.`

## 8. Profiles

Route `CommunityProfile` (yours or anyone's), Header/Title showing the handle.
- **Header card:**
  - the 64 initials avatar
  - the name in `profileName` 26 bold
  - `@handle` in 15 `textSecondary`
  - a StatRow: `mows this season`, `following`, `followers`
  - under it, someone else's profile shows `Follow` / `Following`, a full-width Primary or
    Secondary
  - `mows this season` counts posted sessions with job `mow` since Jan 1, local to the viewer
- **Below:** their post cards, newest first, paged as the feed.
- Your own profile has no Follow button. Its `...` has no Report or Block.
- **Not found** (deleted, hidden or blocked): centered `This profile is not available.` and a
  `Back` text button.

## 9. Save mow and the post switch

When signed in, Save mow (and Mow edit) gets one row at the bottom of its form, above the save
button: a switch `Post to followers`.
- **Default:** the account setting, which is on. Mow edit shows the current state.
- **Saving with it on:** posts after the local save succeeds.
  - A failed post never blocks or undoes the save.
  - The mow is queued and retried on the next launch and the next save, up to 7 days, then
    dropped and dev-logged.
  - The queue is a persisted key with a version envelope, like every other key.
- **Turning it off in Mow edit:** unposts.
- **Editing a posted mow:** updates its post.
- **Deleting a mow:** deletes its post.
- Pre-emergent and leaf cleanup get the same switch.

## 10. Engineering notes (for the app track, not decisions to re-open)

- **Backend:** Supabase.
  - Tables: `profiles`, `posts`, `follows`, `reactions`, `blocks`, `reports`. Row level security
    on every table. A post is readable only by followers who are not blocked either way.
  - A `delete_account` RPC deletes in one transaction.
  - The blocklist is a table and a check function.
  - The report email goes through an Edge Function using the same email provider as the site's
    signup function (`functions/_lib/email.js`).
- **Auth:** `expo-apple-authentication` plus Supabase Auth's Apple provider. This is a native
  dependency, so batch it with a native build.
- **Placement:** behind the `CommunityService` interface (CLAUDE.md: external services sit
  behind an interface). All community code lives in `src/community/`. A fake service backs the
  tests.
- **Switch:** `communityEnabled`, off in store builds until ship. When off, no Community card,
  no segment, no post switch, and no network call.
- **Analytics:** `community_joined`, `follow_added`, `reaction_set` (key), `post_created` (job),
  `report_sent` (reason). No names, handles or ids in properties.

## 11. Needs Kent before the build can run

These are batched for the digest when the build starts, not now:
- Create the Supabase project in Kent's account. The free tier is enough to build on, but it
  pauses after a week idle.
- Enable Sign in with Apple: an Apple Services ID and key in the developer account, entered in
  Supabase. This touches accounts and credentials.
- Supabase Pro ($25 a month) before launch. With the weather plan ($29) that passes the $50
  limit, so it needs Kent's yes then.
- New privacy policy and App Privacy label before v2 ships: name, user id and the post fields as
  "linked to the user". The site track rewrites `privacy.html` and `trust.html` in the same PR
  as the ship switch.

## 12. Look at it on a real phone first

- Apple's sign-in sheet and the join sheet stacked on top of it.
- The Log segment with the floating tab bar, and pull to refresh above the segment.
- The react chip row opening near the bottom edge, over the tab bar.

## Tests

- Which fields a post carries: none of the excluded fields, ever (a snapshot of the payload
  builder, with a mow that has every field).
- Handle validation: length, characters, case folding, reserved words.
- Post switch default from the account setting; unpost on off; update on edit; delete on delete.
- The retry queue: persisted, versioned, drops after 7 days.
- Feed states: signed out, following nobody, posts, first-load error, page error.
- Reactions: one per post, replace, remove, optimistic revert on failure, hidden on own posts.
- Report: reasons only, the failure Alert.
- Block: confirm, then the person disappears from search and feed (fake service).
- Delete account: confirm, sign out, the local log intact.
- Switch off: no card, no segment, no switch, no service call.
