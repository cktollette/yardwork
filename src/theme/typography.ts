export const typography = {
  micro: 11, // tab labels, banner status
  footnote: 12, // outline pills
  beforeTileLabel: 12, // `Before` under the + on the Before you mow card's empty photo tile
  caption: 13,
  eyebrow: 13, // Eyebrow labels (regular, uppercase, letterSpacing 1)
  chip: 14, // selectable Chip labels
  pillAction: 14, // the outline Set / Add pill on a stepper row
  bodySmall: 15,
  body: 16,
  headerTitle: 17, // pushed-screen header titles (Header/Title)
  settingTitle: 17, // a settings row title with a switch (Profile usage data)
  recordControl: 17, // the record screen's circle buttons
  zoneName: 17, // a zone's name on its Lawn card
  equipmentName: 17, // a piece's name on its Garage card
  equipmentDetail: 14, // `Brand Model` under a nickname on a Garage card
  fieldLabel: 14, // the label over a form field (equipment form)
  mapNote: 13, // the note card over the map on lawn drawing (not found, too many points)
  drawStatusDetail: 14, // the regular second part of the lawn drawing status pill
  segmentLabel: 14, // a Segmented control's segment text
  chartSideValue: 17, // this week's minutes beside the Statistics chart headline
  title: 18,
  titleLarge: 20,
  feedValue: 20, // Log feed card stats
  heading: 22,
  statValue: 22, // StatRow values
  patternPlan: 17, // the plan line on the Lawn tab's Pattern card (`Stripes - E-W`)
  patternSuggested: 11, // `Suggested` under a direction chip on the Pattern planner
  compassTag: 11, // the `N` tag over the Pattern planner's preview
  sheetTitle: 24, // Sheet titles (first-mow sheet, location sheet)
  chartHeadline: 26, // the streak headline on the Statistics chart card
  profileName: 26, // the name on Profile's identity row
  largeTitle: 30, // Header/Large (Log, Lawn); settle on device before it ships
  celebrationTitle: 32, // Mow saved title
  lawnTotal: 32, // total lawn area on the Lawn hero card
  heroValue: 40, // hero duration on Home and Save mow
  detailValue: 48, // Mow detail duration
  // DisplayText sizes (bold Home, D-131): earned numbers and one-word answers only.
  heroSeason: 70, // `10 mows` on the Season hero
  heroSession: 68, // the duration on the Session hero
  heroLawn: 56, // `6,200 sq ft` / `0 mows` on the Lawn hero
  cardDisplay: 46, // the big number on a Home card (`14 mows`, `65 days`)
  cardDisplayUnit: 22, // its unit (`mows`, `days`)
  cardWord: 36, // a one-word answer on a Home card (`Thursday`)
  cardWordSmall: 30, // a smaller one (`Dormant`, a last session's duration)
  heroStat: 24, // a stat on a hero
  homeLabel: 14, // the sentence-case label on a Home card (14 medium, textSecondary)
  timer: 88, // Mow record elapsed time; settle on device before it ships
} as const;
