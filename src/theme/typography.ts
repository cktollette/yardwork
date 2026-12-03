export const typography = {
  micro: 11, // tab labels, banner status
  footnote: 12, // outline pills
  caption: 13,
  eyebrow: 13, // Eyebrow labels (regular, uppercase, letterSpacing 1)
  bodySmall: 15,
  body: 16,
  title: 18,
  titleLarge: 20,
  heading: 22,
  statValue: 22, // StatRow values
  largeTitle: 30, // Header/Large (Log, Lawn); settle on device before it ships
  heroValue: 40, // hero duration on Home and Save mow
  detailValue: 48, // Mow detail duration
  display: 72, // legacy timer readout; replaced by `timer` in phase 2
  timer: 88, // Mow record elapsed time; settle on device before it ships
} as const;
