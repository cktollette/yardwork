# App Store listing (v1, App track item 19, D-122)

Text to paste into App Store Connect for Klippa 1.0. Written 2026-12-24 by the app track. Limits
are Apple's; counts are in brackets. ASCII only. Kent pastes it, picks the build, and submits
(submission needs his yes; target 2027-01-26).

## App information

- **Name** [23 of 30]: `Klippa: Lawn Mowing Log`
- **Subtitle** [28 of 30]: `Track every mow, streak, HOC`
- **Primary category**: Lifestyle. **Secondary**: Utilities. (Not Health & Fitness: Health
  data is a side detail of a mow, and that category invites a closer HealthKit review.)
- **Age rating**: 4+ (no user content shared, no web views, no ads).
- **Support URL**: https://getklippa.com/support.html
- **Marketing URL**: https://getklippa.com
- **Privacy policy URL**: https://getklippa.com/privacy.html (drop "beta" from it first, site
  track item 4)
- **Copyright**: `2027 <seller name>` (the seller name is under Blocked on Kent in `docs/now.md`)
- **Price**: Free. No in-app purchases in 1.0.

## Promotional text [119 of 170]

The headline Kent picked 2026-12-31 for the site leads it. Promotional text can change any time
without a review.

```
A good lawn is worth keeping track of. Log every mow in one tap, keep your streak alive, and see when the grass is due.
```

## Description [about 1,650 of 4,000]

```
A good lawn is worth keeping track of.

Klippa is a mowing log for people who cut their own lawn and care how it looks.

Start the timer when the mower starts. Klippa saves the time, the zones you covered, your
height of cut, and the weather, and keeps your streak going week after week.

TRACK EVERY MOW
- One-tap timer, or log a past mow by hand
- Height of cut, clipping bags, equipment, notes, and before and after photos
- Leaf cleanups and pre-emergent applications, logged as their own jobs
- Trace your lawn on a satellite map to get its square footage and mow by zone

KNOW WHEN TO MOW
- Grass growth: how much your lawn has grown since the last cut, from local temperatures and
  your grass type, and when the next mow is due
- A short checklist before you start: raise the deck after a long gap, mow tall in the heat,
  sharpen the blade, change the oil
- A pre-emergent reminder timed to your hardiness zone

SEE YOUR PROGRESS
- Weekly streaks, lifetime totals, and your average height of cut
- A monthly yard report on the 1st: how often you mowed, your longest gap and the 1/3 rule,
  clippings after long gaps, and any big height drops that risk scalping
- Share cards for a single mow or your whole season

APPLE HEALTH
With your permission, Klippa reads your steps, walking distance, and active energy from Apple
Health for the time you were mowing and adds them to that mow. It never writes to Apple Health,
and these numbers stay on your iPhone.

PRIVATE BY DESIGN
Your log, photos, and lawn boundary stay on your iPhone. No account, no ads, and your data is
never sold.
```

## Keywords [89 of 100]

```
lawn,mowing,mower,grass,yard,lawn care,height of cut,mow log,tracker,streak,turf,reel,cut
```

(Words already in the name and subtitle are indexed anyway; "Klippa" is left out for that
reason.)

## What's New (1.0)

```
First release.
```

## App Review information

- **Sign-in required**: No. There are no accounts.
- **Contact**: Kent's name, phone, and email (Kent fills these in).
- **Notes** (paste as is):

```
Klippa has no accounts or login. Everything is stored on the device.

The first launch opens a short setup (goal, zone, grass type, lawn). Every step can be skipped.

To log a mow without going outside:
1. Open the Mow tab and tap Start. Wait a few seconds, tap Pause, then Finish.
2. On Save mow, tap Save (then Save anyway, since the mow was short). The mow appears on Home and in the Log tab.
Or on Home, tap "Log a past mow", set any date, time, and duration, and tap Save.

To see the map: open the Lawn tab and tap Draw your lawn. Search an address (for example "1 Apple Park Way,
Cupertino") and tap points on the map to trace an area, then tap Done.

Permissions:
- Location (when in use) centers the satellite map on the user's yard when they trace it, and
  gives a coordinate for the weather on a mow if no lawn is traced. It is never used in the
  background.
- Apple Health (read only: steps, walking distance, active energy) adds the user's activity
  during a mow to that mow. It is asked for the first time a session of at least one minute is
  saved. To see it, log a past mow with a 30 minute duration. It is named on the Mow tab, on the
  Profile tab, and on the detail screen of any mow that has Health data. Klippa never writes to Health. The write usage string exists only
  because a library in the app references HealthKit write APIs; the app never calls them.
- Photos and camera add before and after photos to a mow.
- Notifications are optional and only schedule local reminders (a pre-emergent reminder and a
  monthly report on the 1st). There is no push server.

Weather comes from OpenWeather and Open-Meteo, maps from Mapbox; credits are on the Profile tab
and on the map.
```

## Screenshots

- **Size**: 6.9-inch, 1320 x 2868 portrait (iPhone 16 Pro Max). App Store Connect scales these
  down for smaller iPhones. No iPad screenshots: the app is iPhone only (item 17).
- **Source**: the smoke run's captures (`git fetch origin smoke-screenshots`). Since the run
  of 2026-12-26 they are 1320 x 2868 (iPhone 16 Pro Max), ready to upload as they are.
- **Order and captions** (2026-12-26, from Kent's list of 19 rules: the first screenshot shows the
  result, and captions sell the result, not the feature):
  1. A share card over a striped lawn photo - "A lawn worth showing off" (the smoke flow has to
     capture the share sheet first)
  2. `01-home.png` with the grass growth card in view - "Know when to mow"
  3. `06b-statistics-chart.png` - "Watch the streak grow"
  4. `04-lawn.png` - "Know your lawn to the square foot"
  5. `03-mow-detail.png` - "Every cut, remembered"
- Capture these from the release candidate, after the last look and feel change has merged.
- Captions need the design track if they go on the images; plain captures are acceptable.

## Privacy label check (2026-12-24)

Published 2026-12-07 (D-093): Device ID, Product Interaction, Crash Data; each not linked to the
user, not used for tracking, purpose Analytics (and App Functionality for crash data). What the
app sends today, against it:

| Data | Leaves the phone to | On the label? |
|---|---|---|
| Install ID, events, crash reports | PostHog (ours) | Yes |
| Device model, OS, app version, language, time zone | PostHog | Covered by the above |
| Steps, distance, active energy | Nowhere (read from Health, kept on device) | Not needed |
| Photos, notes, lawn boundary, log | Nowhere | Not needed |
| Rounded lawn coordinate (about half a mile), at mow save | OpenWeather, direct from the phone | Yes, Coarse Location (since 2026-12-28) |
| Rounded lawn coordinate and day range, for daily weather | Our endpoint on Cloudflare (with the IP address), which asks Open-Meteo without the IP | Yes, Coarse Location (since 2026-12-28) |
| Map area viewed, address search text | Mapbox, direct from the phone (telemetry off) | **No** |

Apple counts data as collected when it leaves the device and the developer or its third-party
partners can keep it longer than the request needs. The weather and map providers receive a
location from the phone for each request and their own policies allow logging. The cautious
reading is to add **Coarse Location**: not linked to the user, not used for tracking, purpose
App Functionality. Kent said yes on 2026-12-27 and published it on 2026-12-28. The label now reads
Coarse Location, Device ID, Product Interaction, Crash Data. Search History stays off.

Checked again 2026-12-29, when daily weather moved behind our own endpoint: no label change.
Coarse Location, not linked, not tracking, App Functionality still describes it (two decimals is
coarse by Apple's definition). It is now also collected by us, not only by a partner: Cloudflare
keeps sampled request records for up to 31 days, which can hold the IP and the rounded coordinate.

## Where it launches (2026-12-28)

The seller is Kent's own legal name (App Store Connect > Business). Decided 2026-12-29 (Kent,
D-133): United States only for v1. Kent set availability to the United States only in App Store
Connect on 2026-12-29 (it was the default, 175 countries).
The app speaks US lawn care (USDA zones, F, US grass types). EU distribution needs a trader status
declaration under the Digital Services Act; an app that sells a subscription (Pro, after the free
launch) is a trader, and a
trader's address, phone and email appear on the EU product page, which for an individual account
is a home address. Declaring non-trader while selling Pro would not be accurate. Add the EU only
with a business address.

