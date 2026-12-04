export const typography = {
  micro: 11, // tab labels, banner status
  footnote: 12, // outline pills
  caption: 13,
  eyebrow: 13, // Eyebrow labels (regular, uppercase, letterSpacing 1)
  chip: 14, // selectable Chip labels
  pillAction: 14, // the outline Set / Add pill on a stepper row
  bodySmall: 15,
  body: 16,
  headerTitle: 17, // pushed-screen header titles (Header/Title)
  recordControl: 17, // the record screen's circle buttons
  title: 18,
  titleLarge: 20,
  feedValue: 20, // Log feed card stats
  heading: 22,
  statValue: 22, // StatRow values
  sheetTitle: 24, // Sheet titles (first-mow sheet)
  largeTitle: 30, // Header/Large (Log, Lawn); settle on device before it ships
  celebrationTitle: 32, // Mow saved title
  heroValue: 40, // hero duration on Home and Save mow
  detailValue: 48, // Mow detail duration
  timer: 88, // Mow record elapsed time; settle on device before it ships
} as const;
