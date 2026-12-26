# Share card Stories layout spec

Status: built (#174, 2026-12-25; spec 2026-12-24), for App track item 20, first of v1.5 "Show
off your lawn" (D-122). Backlog row "Share card 9:16 Stories layout" (Prove, v1.5, S). Part of
the redesign spec (`docs/design/redesign.md`, Share card): every token, type size, and rule
there applies unchanged, and this file only adds a second canvas. No new tokens. No Figma frame:
the Story card is frames 58:457 (no photo) and 60:553 (photo) restacked on a taller canvas, with
the positions below. Decision: D-123.

What it is: the same share card, also offered as a 1080 x 1920 image that fills an Instagram or
Facebook Story without bars or cropping. It attaches to the mow (it is the mow's own card) and
exists for the moment after a good cut, when people post.

What it is not: no direct "Share to Instagram Stories" button (that needs a Meta app ID and the
user's Instagram app; the iOS share sheet already lists Instagram), no stickers, no video, no
new data on the card, no template picker beyond the two sizes.

## 1. Which cards

Every card the share sheet shows gets both sizes, with the same `ShareCardModel`: mow, leaf
cleanup, pre-emergent (and its SEASON OPEN variant), and the Season Recap. No drawn field changes. As built, `ShareCardModel` carries a
`kind` (mow, leaf_cleanup, pre_emergent, season_recap) used only by the `card_shared` event
(section 5); it is never drawn. The
card component takes a `format: 'square' | 'story'` and lays the same fields out on the chosen
canvas. The base card stays free in both sizes; the Season Recap stays listed as Pro (D-103),
ungated until Pro exists.

## 2. The Story canvas

1080 x 1920, captured at that size whatever the preview scale. Side padding 80, content width
920, as the square card.

**Safe area.** Instagram and Facebook draw the profile bar over the top of a Story and the reply
field over the bottom. Every piece of text and the wordmark sit between y 250 and y 1580 (250
clear at the top, 340 at the bottom). Only the ground or the photo goes outside that band.

**No photo** (the 58:457 card, restacked). `surface` fills the canvas. Top to bottom:

1. Top row, top edge at 260: the gradient wordmark 318 wide at the left; the date in `shareDate`
   `textSecondary` at the right, centered on the wordmark (as the square card).
2. The data column, pinned so the footer row's bottom edge sits at 1580, laid out in flow, top
   to bottom, exactly as the square card's lower half: hero (eyebrow, then `shareHero`), 30, the
   2 px `hairlineOnSurface` rule, 30, the StatRow (109 tall, up to 3 cells with 1 px rules), 30,
   the footer row (tools or methods at the left, `getklippa.com` at the right). Cells, rule and
   footer follow the square card's omission rules (no cells: no rule).
3. LawnArt of the covered zones (the Season Recap: every zone), centered in the space between
   the top row's bottom edge plus 60 and the data column's top minus 60, at most 920 wide and
   760 tall, aspect kept. No lawn drawn: no art and nothing in its place; the data column stays
   pinned to the bottom, so the hero sits low with open ground above it (Strava's restraint, not
   a gap to fill).

**With an After photo** (the 60:553 card, restacked). The photo fills the 1080 x 1920 canvas
(cover, center crop) under `photoScrim`. The date alone at the top right, top edge at 260. The
photo card's one column (eyebrow and hero, 28, rule, 28, three left-aligned cells, 28, the footer
row with the white wordmark 269 wide and `getklippa.com`) pinned so its bottom edge sits at 1580.
No LawnArt, no tools line, as the square photo card.

The square card is unchanged: the same component draws it, and its positions in `redesign.md`
stand.

## 3. The share sheet

`ShareCardModal` gains a size choice between the title and the preview panel.

- A centered row of two pills, 8 apart, 16 under the title: `Square` and `Story`. Pills are 36
  tall, 16 horizontal padding, 15 semibold, radius `pill`. The chosen one is filled (`primary`
  fill, white text); the other is an outline pill (`outline` edge, `ink` text): filled means
  chosen. `accessibilityRole` `radio` in a `radiogroup` labelled `Card size`, with the selected
  state set.
- The preview panel follows, 16 under the pills, and shows the chosen size. Square: as today
  (`previewSize` square). Story: the preview's height is the smaller of `previewSize * 1.25` and
  45 percent of the window height (an iPhone SE's 667 pt screen gets 300, so `Close` stays on
  screen), and its width is that height times 9/16, centered in the panel. The panel keeps its `background` fill, 16
  padding and radius 12, so the sheet grows by a quarter of the preview, never by a full 9:16.
  The safe-area band is not drawn on the preview.
- `Share` captures the chosen size: `captureRef` with `width` 1080 and `height` 1080 or 1920.
  The off-screen capture target renders the chosen size only.
- Switching sizes while `Sharing...` is shown is disabled (the pills dim to 40 percent, as the
  disabled Button), so the capture never changes under the user.
- The choice is remembered on the device: a new key `@yardwork/share-format` (versioned
  envelope, additive, `'square' | 'story'`). First use: `Square`. A failed read falls back to
  `Square` and dev-logs; a failed write is ignored (it is a preference, not data) and dev-logs.

Copy, all ASCII: `Square`, `Story`, the existing title, `Share`, `Sharing...`, `Close`. Errors
are the existing Alert `Could not share` / `Please try again.`, sheet left open.

## 4. States

| State | Square | Story |
|---|---|---|
| Mow, lawn drawn, no photo | as today | art between top row and data column |
| No lawn drawn | as today | no art; data column pinned low |
| After photo | as today | photo fills 1080 x 1920, column pinned at 1580 |
| Leaf cleanup (bags hero or time hero) | as today | same hero rules, Story positions |
| Pre-emergent, SEASON OPEN, Season Recap | as today | same fields, Story positions |
| No stat cells | as today | no rule, no StatRow; the footer follows the hero by 30 |
| Capture or share fails | Alert, sheet stays open | same |
| Share-format key unreadable | `Square` chosen | |

## 5. Analytics

One new event so the next design call has data: `card_shared`, sent when the iOS share sheet was
shown (`captureAndShare` returned true), with properties `format` (`square` or `story`),
`kind` (`mow`, `leaf_cleanup`, `pre_emergent`, `season_recap`), and `photo` (true when the card
used an After photo). Categories only, as the privacy policy already describes (`An event can
carry counts and categories`); no site or policy change. It respects the usage data switch like
every event.

## 6. Build split

One PR (S): the `format` prop and Story layout in `MowShareCard`, the pills, preview, capture
size and stored choice in `ShareCardModal` and `captureAndShare`, the key, and the event.

Tests: the Story card renders at 1080 x 1920 and every text node's frame lies between y 250 and
1580 (no photo and photo, with the longest copy: a `1:02:18` hero, three cells, a long tools
line); no lawn drops the art and keeps the column bottom at 1580; leaf cleanup and Season Recap
models render in Story; the pills switch the preview and the capture size; the choice persists
and a bad stored value reads as `Square`; pills are disabled while sharing; `card_shared` fires
once on a shown sheet with the right `format`, `kind` and `photo`, not on a failure, and not
when the usage switch is off.

Look at it on a real phone first: the sheet with the Story preview on a small phone (it must not
push `Close` off screen), and one Story posted to Instagram to see the profile bar and reply
field clear the wordmark and the footer.
