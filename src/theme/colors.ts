export const colors = {
  // Brand palette
  ink: '#2D2A32',          // primary text, replaces #111827
  primary: '#2E5E43',      // actions/brand green (rebrand v2), was #468367
  greenLight: '#66B287',   // fills, progress, positive accents, selected-chip fill. FAILS
                           // contrast for text on light backgrounds — never use for text on white.
  primaryPressed: '#254B36', // pressed state for primary fills (new primary darkened ~20%)
  background: '#F4F4F5',    // the ground every screen sits on. Cards (`surface`) are a
                           // plane on it by value: no border, no shadow.

  // Derived / functional
  surface: '#FFFFFF',        // cards and sheets
  // Redesign tokens (docs/design/redesign.md). One token, one job: `track` and
  // `hairlineOnGround` share a hex today but must not stand in for each other.
  track: '#D9D9DA',          // ring track, zero-week chart stubs, sheet grabber, progress track
  hairlineOnSurface: '#E2E1E2', // 1 px rules and dividers inside white cards
  hairlineOnGround: '#D9D9DA',  // 1 px rules directly on the ground
  primaryTint: '#EAEFEC',    // active tab capsule, numbered step badges
  outline: '#D1D0D2',        // outline pills, unselected chips, secondary button edge
  stripeLight: '#94C9AB',    // light mowing stripe (LawnArt, Mow tab disc)
  lawnFill: '#B9C7C0',       // flat lawn outline fill (Profile avatar)
  placeholderStroke: '#8B888F', // dashed outline of something not drawn yet (empty Lawn hero)
  chartBarPast: '#B0C2B8',   // an earlier week's bar on the 12 week chart (`primary` at 38
                             // percent over a white card, flattened so it is its own value)
  tabBarSurface: 'rgba(255, 255, 255, 0.72)', // floating tab bar: white wash over the blur
  photoControl: 'rgba(45, 42, 50, 0.6)', // trough of a control laid over a photo (Before / After)
  photoMoreWash: 'rgba(45, 42, 50, 0.6)', // ink 60%: the Lawn Album card's last tile under `+N`
  mapChrome: '#FFFFFF',      // floating controls and the ring line over the satellite map (Lawn drawing, Home's hero map)
  onPhoto: '#FFFFFF',        // text and the wordmark on a picture or a deepGreen ground (share card, Home)
  onPhotoSecondary: 'rgba(255, 255, 255, 0.85)', // labels on a picture or a deepGreen ground
  photoScrim: 'rgba(0, 0, 0, 0.35)', // the dim over the After photo on the share card
  cameraControlEdge: 'rgba(255, 255, 255, 0.6)', // edge of an unchosen pill on the camera (D-124)
  textSecondary: '#57545C',  // ink-derived ~70%, replaces #6b7280 #4b5563 #374151
  textMuted: '#8B888F',      // ink-derived ~45%, replaces #9ca3af
  destructive: '#B4534B',    // warmed red, replaces #dc2626 and #fca5a5
  warning: '#C08A3E',        // caution amber, replaces #f59e0b
  textOnColor: '#FFFFFF',    // text on primary/destructive fills
  scrim: 'rgba(45, 42, 50, 0.5)', // canonical sheet/modal backdrop (ink-tinted)
  // Bold Home (docs/design/bold-home.md, D-131).
  deepGreen: '#173F2B',      // ground of the season card and of a Home hero with no picture
  seasonBar: '#66B287',      // odd bars on the season card
  seasonBarAlt: '#4F9270',   // even bars on the season card
  seasonBarLatest: '#BFE36A', // the latest mow's bar on the season card, and nothing else
  growthArea: '#DCE9E1',     // the area under the grass growth curve
  growthUsual: '#8B888F',    // the dashed usual line on the grass growth curve
  heroScrim: 'rgb(12, 28, 18)', // the scrim over a Home hero picture (opacity per stop)
} as const;
