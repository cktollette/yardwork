# Lawn Album spec

Status: ready to build (design track, 2026-12-29). For App track item 20, the third piece of v1.5
"Show off your lawn" (D-122). Backlog row: "Lawn Album (property photo timeline, side-by-side
compare)" (Track, v1.5, M).

The redesign spec (`docs/design/redesign.md`) applies: its tokens, components and rules. One new
color token, `photoMoreWash` (section 2). There is no Figma frame: one card on Lawn and three screens, all built from existing
parts (Card, Eyebrow, Header/Title, ErrorState, the camera's dark chrome).

Decision: D-135.

What it is: every photo you have taken of your lawn, in one place, newest first. Two of them can
be laid over each other with a slider, so April's thin turf and July's stripes sit in the same
frame. The camera overlay (D-124) makes the shots line up. The album is where that pays off.

Every photo in it belongs to a session, so the album celebrates the mow (Prove pillar). It
stores nothing new and has no backend.

What it is not:
- no new photo storage, no photos that are not on a session
- no more than the two slots per session (the "Multiple before/after photos" row stays its own v1.5 item)
- no editing, filters, zoom, captions or albums per zone
- no delete in the album
- no share card for a comparison (a later item if the album earns it)

## 1. The photos

`albumPhotos(sessions)` is a pure function in `src/album/albumPhotos.ts`, input
`mowRepository.listMows()`.

- **What counts:** every session of any job (mow, leaf cleanup, pre-emergent) that has a
  `beforePhotoUri` or `afterPhotoUri`. Each slot gives one album photo:
  `{ uri, sessionId, slot: 'before' | 'after', job, takenAt }`.
  - `takenAt` is the session's `startedAt`. EXIF is stripped (D-057), so the session date is
    the photo date.
- **Order:** newest first by `takenAt`. Within one session, After comes before Before.
- **Missing files:** a URI whose file does not exist is dropped and dev-logged, never shown as
  a broken tile. Check with the PhotoStore (add `exists(uri)` beside `isStored`).
  - `albumPhotos` stays pure and takes the existence check as an argument.

## 2. Lawn tab: the Album card

On `LawnHomeScreen`, a new card sits directly under the hero card, above the zone cards. In the
empty Lawn state it sits under the `Draw your lawn` card. The album does not need a drawn lawn.

**With 1 or more photos**, the whole card is one pressable with role `button` and label
`Lawn Album, 24 photos`:
- **Top line:** the eyebrow `LAWN ALBUM` at the left. At the right, the count in 15
  `textSecondary` and a 16 chevron in `textSecondary`: `24 photos` (`1 photo`).
- **Strip (12 below):** the newest photos as square tiles.
  - Tiles: up to 4, equal width across the card's inner width, 4 apart, radius 8, `resizeMode`
    cover. With fewer than 4 photos the tiles keep the 4-up size and sit left-aligned; the rest
    of the row stays empty.
  - The fourth tile, when there are more than 4 photos: the photo under an `ink` 60 percent
    wash (new token `photoMoreWash`, `ink` at 60 percent; same value as `photoControl` but a
    different job, so its own token) with `+N` centered in 17 semibold white, where N is the count past the
    first 3. 24 photos gives `+21`.
- **Tap:** pushes `LawnAlbum`.

**With 0 photos**, the card is not pressable:
- the eyebrow `LAWN ALBUM`
- 8 below, in 15 `textSecondary`: `Photos from your mows collect here. Add a Before or After
  photo when you save a mow.`
- no strip, no chevron

**Loading:** the card renders with the Lawn screen's data, from the same `useAsyncResource`
load (add the sessions to it). No separate spinner.

**Error:** the Lawn screen's ErrorState already covers a failed load.

## 3. The Album screen (route `LawnAlbum`)

Header/Title `Lawn Album`. Ground `background`. Content padding 16. It scrolls as a
`SectionList` (virtualized, rows of 3).

1. **Compare card**, when the album has 2 or more photos. A Card:
   - **Eyebrow:** `FIRST AND LATEST`.
   - **12 below, two tiles:** side by side, 4:3 each, equal width, 8 apart, radius 8. The left
     tile is the oldest photo and the right is the newest.
   - **Under each tile (6 below):** its date in 13 `textSecondary`, `Apr 12, 2026`
     (`formatMowDate`).
   - **12 below:** a Secondary button, full width, `Compare`. It opens Compare (section 5) with
     this pair.
   - Hidden with 1 photo.

2. **The grid**, 24 below the card (or at the top when there is no card).
   - **Sections:** one per month. The header is an Eyebrow with `formatMonthHeading`
     (`JUNE 2026`), 16 above it (0 for the first) and 8 below it.
   - **Tiles:** 3 per row, square, 2 apart, no radius (a contact sheet). Each tile is the photo
     with `resizeMode` cover.
   - **Corner tag:** a tile from a leaf cleanup or a pre-emergent carries a white pill tag in
     the bottom left corner, 6 in from the edges: 11 semibold `ink`, padding 6 x 2, text `Leaves`
     or `Pre-emergent`. Mow photos carry no tag, because they are the default.
   - **Accessibility:** each tile has role `imagebutton` and the label `After photo, mow, Jun 14,
     2026` (or `Before photo, leaf cleanup, ...`).
   - **Tap:** opens the Viewer (section 4) at that photo.
   - **Bottom:** the grid pads by the safe area plus 24. This is a pushed screen, so there is no
     tab bar.

**States:**

| State | What shows |
|---|---|
| Loading | the Header, an empty ground, no spinner for the first 300 ms, then the app's ActivityIndicator centered |
| Failed read | ErrorState via `useAsyncResource`, `Retry` reloads |
| 0 photos (every photo removed since the card was tapped) | centered 15 `textSecondary`: `No photos yet. Add a Before or After photo when you save a mow.` |
| 1 photo | no Compare card; one tile |
| 2 or more | the Compare card and the grid |

The screen reloads on focus, so a photo added or removed in Mow edit shows on return.

## 4. Viewer (route `LawnAlbumPhoto`, full-screen modal)

The camera's dark chrome: `ink` ground, light status bar, portrait only.

- **Paging:** a horizontal paging `FlatList` over the album in the grid's order, opened at the
  tapped photo. Each page shows the photo contained (never cropped), centered vertically.
  Pinch does nothing.
- **Top bar** (safe area top + 8, 16 side inset):
  - Left: the close `x` (24, white, 44 pt hit area, label `Close photo`), as on the camera.
  - Centered: two lines in white. The date in 15 semibold (`Jun 14, 2026`). Under it, in 13
    `onPhotoSecondary`: `After - Mow` (`Before - Leaf cleanup`, `After - Pre-emergent`).
- **Bottom bar** (24 above the safe area bottom, 16 side inset), two controls on one row:
  - Left: the text button `Open mow` in white 15 semibold. It reads `Open leaf cleanup` or
    `Open pre-emergent` to match the job. It closes the viewer and pushes `MowDetail` for that
    session.
  - Right: the `Compare` capsule, `greenLight` fill with `ink` 15 semibold text, height 40,
    padding 18 (the camera's `Use photo` style). It opens Compare with the album's oldest photo
    and this one.
    - If this photo is the oldest, the pair is this photo and the newest.
    - With only 1 photo in the album, the capsule is hidden.
- **Missing file on swipe:** this happens only if a file is deleted mid-view. Drop it from the
  list and show the next photo.

## 5. Compare (route `LawnAlbumCompare`, full-screen modal)

The same dark chrome. One 4:3 box holds both photos: full width, vertically centered.

- **The two photos:** the older photo fills the box. The newer one fills the same box and is
  clipped from the left edge to the divider. Both use cover with a center crop, the camera's
  ghost rule, so photos shot through the overlay line up.
  - Older on the right side and newer on the left reads as before and after, left to right,
    once the divider moves.
- **Divider:** a 2 pt white vertical line the full height of the box. It starts at 50 percent.
  - A 44 pt white circle centered on it holds two small `ink` chevrons, left and right, drawn
    as on the camera's close glyph.
  - Drag anywhere on the box to move it, clamped from 0 to 100 percent of the width.
  - Built with `PanResponder`, as on Lawn drawing. No new native dependency.
- **Accessibility:** the box has role `adjustable`, label `Compare photos`, and value `Newer
  photo shows 50 percent`. Increment and decrement move the divider 10 percent.
- **Corner labels:** inside the box, 8 in from the top corners: white pill tags (11 semibold
  `ink`, padding 6 x 2). The newer photo's date sits top left and the older photo's date sits
  top right, `Jul 19` style (`formatMowDay`, adding the year when the two photos fall in
  different years: `Jul 19, 2026`). Each tag stays visible over its own photo, whatever the
  divider position.
- **Top bar:** close `x` at the left (label `Close compare`). Centered, in 15 semibold white:
  the gap between the two photos, as `86 days apart` (`1 day apart`, `Same day` for a Before
  and After of one session).
- **Picker under the box** (24 below), so either photo can be swapped:
  - Two outline pills on one row, centered, 12 apart, with white at 60 percent edge
    (`cameraControlEdge`) and white 15 semibold text. They hold each photo's date in the
    `Apr 12, 2026` format.
  - The pill being changed fills `greenLight` with `ink` text. Filled means chosen.
  - Tap a pill and a strip of 56 pt square thumbnails of the whole album (oldest first) slides
    up under it. It scrolls horizontally, 4 apart, and the current photo has a 2 pt
    `greenLight` ring.
  - Tap a thumbnail to set that side. The two sides are re-sorted so the older photo is always
    the base, and the strip closes. Tap the filled pill again to close it without a change.
  - Choosing the same photo for both sides is not possible: that thumbnail is dimmed to 40
    percent and does nothing.
- **Bottom:** nothing else. No share and no save.

| State | What shows |
|---|---|
| Normal | two photos, divider at 50 percent |
| A file goes missing while open | Compare closes; the album reloads and drops it |
| Photo fails to decode | the box shows the `ink` ground with 15 `onPhotoSecondary` `Could not load this photo.`; the picker stays usable |

## 6. Free and Pro

The Lawn Album is a Pro feature (D-126 keeps it as a reason to pay: it is celebration). Pro does
not exist yet, so the album ships to everyone with no gate and no lock, as D-103 and D-115 did.
The photos themselves stay free forever: on Save mow, Mow detail and the share card. When Pro is
built, the Album card stays visible to free users. Tapping it is the paywall moment. That is
decided in the Pro build, not here.

## 7. Privacy

Nothing leaves the phone. The album reads files already in the app's photo store (EXIF stripped).
No new permission. No site or policy change.

## 8. Analytics

No new events. Screen views of `LawnAlbum`, `LawnAlbumPhoto` and `LawnAlbumCompare` come from
the existing screen tracker. Before Pro, they show whether anyone opens the album.

## 9. Build split

One PR (M). No native change: `FlatList`, `SectionList` and `PanResponder` are all React
Native. It does not need to ride a native build.

- `src/album/albumPhotos.ts`: the pure list, plus `firstAndLatest`, `daysApart` and
  `compareOrder` (older is the base).
- `photoMoreWash` in `src/theme/colors.ts` (`rgba(45, 42, 50, 0.6)`).
- `PhotoStore.exists(uri)` (filesystem: `File(uri).exists`; the in-memory test store: a set).
- `LawnAlbumCard` on `LawnHomeScreen`, with the sessions added to its load.
- `LawnAlbumScreen`, `LawnAlbumPhotoScreen` and `LawnAlbumCompareScreen`, registered in
  `App.tsx`. The two dark screens are `presentation: 'fullScreenModal'` with the header hidden,
  as the camera does.

**Tests:**
- `albumPhotos`:
  - both slots
  - After before Before within a session
  - newest first across sessions
  - leaf cleanup and pre-emergent included, with their job
  - a missing file dropped
  - no photos gives an empty list
- `firstAndLatest` with 1 photo, 2 photos and many.
- `daysApart`: same session (`Same day`), 1 day, many days, across a DST change (calendar days,
  local time).
- Album card:
  - 0 photos (copy, not pressable)
  - 3 photos (3 tiles, no `+`)
  - 5 photos (`+2` on the fourth tile)
  - the count label `1 photo` / `24 photos`
  - a tap navigates
- Album screen:
  - month sections in order
  - the Compare card hidden with 1 photo
  - the tag on leaf cleanup and pre-emergent tiles only
  - a failed read shows ErrorState
- Viewer:
  - opens at the tapped index
  - `Open mow` navigates to that session (and the leaf cleanup label)
  - `Compare` is hidden with 1 photo
  - the pair rule (this photo with the oldest, or the newest when this is the oldest)
- Compare:
  - the divider clamps from 0 to 100 percent
  - accessibility increment and decrement move 10 percent
  - picking a newer photo for the base side re-sorts the two
  - the same photo can't be picked twice
  - the year shows only when the years differ

**Look at it on a real phone first**, and flag it in the digest. Gestures have broken only on
device before. Check that:
- the Compare drag tracks the finger without lag
- the divider doesn't fight the modal's swipe-down
- the viewer's paging doesn't swallow the close tap
- the corner tags stay readable over bright turf
