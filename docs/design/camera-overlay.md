# Camera overlay spec (consistent lawn photos)

Status: ready to build (design track, 2026-12-25), for App track item 20, second of v1.5 "Show
off your lawn" (D-122). Backlog row "Camera overlay for consistent photos" (v1.5, M). Part of
the redesign spec (`docs/design/redesign.md`): its tokens, components, and rules apply. No new
color tokens (the camera is a dark-chrome surface, so it takes `greenLight` as the tab bar
capsule and banner do). No Figma frame: one full-screen camera with three controls, specified
below. Decision: D-124.

What it is: when the user taps `Take photo` for a Before or After photo, Klippa opens its own
camera instead of the system one, and lays the last lawn photo faintly over the viewfinder so
the new shot lines up with it: same spot, same framing, every mow. It attaches to the mow (the
photos are the mow's own) and it is what makes the Lawn Album (the next v1.5 item) worth
scrolling: a stack of photos from one spot shows the lawn change.

What it is not: no filters, no zoom, no front camera, no video, no editing, no auto-capture, no
AR guides. Choosing from the library is unchanged.

## 1. Where it opens

Every `Take photo` in the app goes through it; nothing else changes:

- Save mow and Mow edit, the Photos card (`PhotoSlots`): the action sheet keeps `Take photo`,
  `Choose from library`, `Cancel`. `Take photo` opens the Klippa camera for that slot.
- The Before you mow card on Mow (record) (D-113): its photo tile opens the Klippa camera for
  the Before slot.

`pickImage('camera')` becomes `takeLawnPhoto(slot, reference)`, which resolves to a temp URI or
undefined exactly as today, so the callers, `stageBeforePhoto`, and the PhotoStore re-encode
(downscale and EXIF strip, D-057) are untouched.

## 2. The reference photo (the ghost)

Picked once when the camera opens, from photos already in the app's store:

1. After slot, and this mow already has a Before photo (staged or picked): that Before photo.
   The pair is the point of before and after.
2. Otherwise: the newest stored photo on any earlier session, After preferred over Before when
   one session has both. Leaf cleanups and pre-emergents count: it is the same lawn from the
   same spot.
3. No stored photo anywhere: no ghost (first run, below).

A stored URI whose file is missing is skipped and the next one is tried (dev-logged, never an
error to the user).

## 3. The camera screen

A full-screen modal over everything, `ink` ground (`#2D2A32`; the camera is dark chrome).
Status bar light. Portrait only.

- **Viewfinder**: the back wide camera (1x, no zoom; pinch does nothing), 4:3, full width,
  vertically centered. Above and below it, `ink`. Flash off, never shown.
- **Ghost**: the reference photo over the viewfinder at 35 percent opacity, scaled to cover the
  same 4:3 box (center crop), so the two line up edge to edge. It never appears in the captured
  photo (it is a view over the preview, not part of the capture).
- **Top bar** (safe area top + 8, 16 side inset): a close button at the left (the drawn `x`
  glyph, 24, white, 44 pt hit area, label `Close camera`). At the right, the slot as text, 15
  semibold white: `Before` or `After`.
- **Bottom bar** (centered 24 above the safe area bottom):
  - The shutter in the center: a 72 pt white ring (4 pt) around a 60 pt white disc;
    pressed, the disc scales to 0.9. Label `Take photo`.
  - At the left, 24 from the edge, centered on the shutter: the ghost toggle, a pill 36 tall,
    16 padding, 15 semibold. Ghost on: filled `greenLight` with `ink` text `Ghost`. Ghost off:
    outline (white at 60 percent edge) with white text `Ghost`. Filled means chosen. Label
    `Show last photo`, role `switch`. Starts on whenever there is a reference; hidden when there
    is none.
  - Nothing at the right (the shutter stays visually centered on the screen, not in a group).
- **Caption**, 12 under the viewfinder, 15 white at 85 percent, centered, 280 wide:
  - With a ghost: `Line up with your last photo.` (after rule 1: `Line up with your Before
    photo.`)
  - Without one (first run): `Shoot from a spot you can find again. Next time, Klippa shows this
    photo faintly so you can line up.`

**After the shutter**: the frame freezes in the viewfinder (no ghost) and the bottom bar becomes
two buttons, 16 apart, centered: `Retake` (text button, white) and `Use photo` (a `greenLight`
filled capsule with `ink` text, as the banner's `Finish`). `Use photo` closes the camera and
returns the URI; `Retake` goes back to live. Close at any time returns undefined and keeps
nothing.

## 4. States

| State | What the user sees |
|---|---|
| Reference found | ghost on at 35 percent, toggle shown, `Line up with...` caption |
| No reference | no ghost, no toggle, first-run caption |
| Camera permission not determined | the iOS prompt (string as today); on allow, the camera |
| Camera permission denied | no camera; the existing Alert `Camera access needed` / `Enable access in Settings to add a photo.` |
| Camera fails to start (no camera, hardware error) | Alert `Camera unavailable` / `Choose a photo from your library instead.`, camera closes, nothing saved |
| Capture fails | Alert `Could not take the photo` / `Please try again.`, back to live |
| App backgrounded while live | on return, live again; a frozen frame stays frozen |

## 5. Engineering notes

- `expo-camera` is a new native dependency (its config plugin: camera permission string as
  today, `microphonePermission: false`, since nothing records audio). Any change to `app.json`
  plugins needs a new native build: batch it with the next native change, as CLAUDE.md asks.
  `expo-image-picker` stays for the library.
- Capture with `takePictureAsync` at full quality (the PhotoStore re-encodes after), `exif:
  false`, and `skipProcessing: false` so the orientation is applied.
- The ghost toggle is not remembered: it starts on every time a reference exists.

## 6. Free and Pro

Taking a photo is generation: free, always. No gate.

## 7. Privacy

Nothing new leaves the phone: the camera writes a temp file that the PhotoStore re-encodes
into app storage (EXIF stripped, as today), and the ghost reads a photo already in that store.
No site or policy change; the camera permission string is unchanged.

## 8. Build split

One PR (M): `LawnCameraScreen` (modal), `chooseReferencePhoto(sessions, slot, currentMow)`
(pure, tested), `takeLawnPhoto` replacing `pickImage('camera')` at both call sites, and the
plugin entry.

Tests: the reference rules (After with a Before on this mow takes it; otherwise the newest
earlier photo, After before Before within a session; leaf cleanups and pre-emergents count; a
missing file is skipped; none gives null); the toggle shows only with a reference and hides the
ghost; close returns undefined; `Retake` returns to live; `Use photo` returns the URI; denied
permission shows the existing Alert; a start failure shows `Camera unavailable`; both call
sites use the new camera and the library path is unchanged.

Look at it on a real phone first: the whole screen (no simulator has a camera), whether 35
percent reads in bright sun, and that the frozen frame matches what was saved.
