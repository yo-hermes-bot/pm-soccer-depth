import type { Outcome } from './types'

export const APP_TITLE = 'Match Depth'
export const APP_TAGLINE = 'Prediction-market order books, replayed against the match clock.'
export const FOOTER_NOTE = '1 s grid, forward-filled books, static replay'

// Data endpoints (Vite serves data/processed under /data)
export const DATA_BASE_PATH = '/data'
export const PROCESSED_INDEX_URL = `${DATA_BASE_PATH}/index.json`
export const processedMetaUrl = (slug: string) => `${DATA_BASE_PATH}/${slug}/meta.json`
export const processedOutcomeUrl = (slug: string, outcome: Outcome) =>
  `${DATA_BASE_PATH}/${slug}/${outcome}.parquet`

// Shared theme — canonical light/dark palette (spec 007 T4: one colour, one meaning)
export const THEME_PALETTES = {
  light: {
    bg: '#fafafa',
    card: '#ffffff',
    fg: '#18181b',
    mut: '#52525b',
    line: '#e4e4e7',
    grid: '#e5e7eb',
    bid: '#0d9488',
    ask: '#e11d48',
    bidText: '#0f766e',
    askText: '#be123c',
    onAccent: '#ffffff',
    polymarket: '#2563eb',
    hyperliquid: '#b45309',
    pascal: '#7c3aed',
    magicmarkets: '#a21caf',
    predictfun: '#4d7c0f',
    sxbet: '#475569',
    limitless: '#78350f',
    pred: '#71717a',
    phasePrePost: '#d4d4d8',
    phaseHalf: '#a1a1aa',
    scoreDraw: '#71717a',
    scoreLead: '#3f3f46',
    scoreDrawText: '#ffffff',
    scoreLeadText: '#ffffff',
    track: '#e4e4e7',
    markerYellow: '#eab308',
  },
  dark: {
    bg: '#18181b',
    card: '#27272a',
    fg: '#e4e4e7',
    mut: '#a1a1aa',
    line: '#3f3f46',
    grid: '#3f3f46',
    bid: '#2dd4bf',
    ask: '#fb7185',
    bidText: '#2dd4bf',
    askText: '#fb7185',
    onAccent: '#18181b',
    polymarket: '#60a5fa',
    hyperliquid: '#fbbf24',
    pascal: '#a78bfa',
    magicmarkets: '#f0abfc',
    predictfun: '#a3e635',
    sxbet: '#94a3b8',
    limitless: '#d6a77a',
    pred: '#a1a1aa',
    phasePrePost: '#3f3f46',
    phaseHalf: '#71717a',
    scoreDraw: '#52525b',
    scoreLead: '#a1a1aa',
    scoreDrawText: '#ffffff',
    scoreLeadText: '#18181b',
    track: '#3f3f46',
    markerYellow: '#eab308',
  },
} as const
export type ThemeMode = keyof typeof THEME_PALETTES
export type ThemePalette = (typeof THEME_PALETTES)[ThemeMode]
export type ThemePaletteKey = keyof ThemePalette

export const THEME_MUTED_DIM = '#71717a'

export function themeTints(palette: ThemePalette) {
  return {
    selection: `color-mix(in srgb, ${palette.fg} 25%, transparent)`,
    rowHover: `color-mix(in srgb, ${palette.fg} 4%, transparent)`,
    activeRow: `color-mix(in srgb, ${palette.fg} 11%, transparent)`,
    warningRow: `color-mix(in srgb, ${palette.mut} 9%, transparent)`,
    chip: `color-mix(in srgb, ${palette.fg} 14%, transparent)`,
  }
}
export type ThemeTints = ReturnType<typeof themeTints>

// Venue color mapping (palette-derived; aggregate = text-strong)
export const VENUE_COLOR_TOKENS = {
  polymarket: 'polymarket',
  hyperliquid: 'hyperliquid',
  pascal: 'pascal',
  magicmarkets: 'magicmarkets',
  predictfun: 'predictfun',
  sxbet: 'sxbet',
  limitless: 'limitless',
  pred: 'pred',
  all: 'fg',
} as const satisfies Record<string, ThemePaletteKey>
export type VenueSlug = keyof typeof VENUE_COLOR_TOKENS

export function themeVenueColors(palette: ThemePalette): Record<VenueSlug, string> {
  const colors = {} as Record<VenueSlug, string>
  for (const slug of Object.keys(VENUE_COLOR_TOKENS) as VenueSlug[]) {
    colors[slug] = palette[VENUE_COLOR_TOKENS[slug]]
  }
  return colors
}

// Legacy aliases resolve through the active theme CSS variables.
export const THEME_COLORS = {
  background: 'var(--color-bg)',
  rail: 'var(--color-rail)',
  panel: 'var(--color-panel)',
  panelRaised: 'var(--color-panel-raised)',
  panelInset: 'var(--color-panel-inset)',
  text: 'var(--color-text)',
  textStrong: 'var(--color-text-strong)',
  muted: 'var(--color-muted)',
  mutedDim: 'var(--color-muted-dim)',
  grid: 'var(--color-grid)',
  border: 'var(--color-border)',
  hairline: 'var(--color-hairline)',
  bid: 'var(--color-bid)',
  ask: 'var(--color-ask)',
  bidText: 'var(--color-bid-text)',
  askText: 'var(--color-ask-text)',
  accent: 'var(--color-accent)',
  warning: 'var(--color-muted)',
} as const

export const THEME_TINTS = {
  selection: 'var(--tint-selection)',
  rowHover: 'var(--tint-row-hover)',
  activeRow: 'var(--tint-active-row)',
  warningRow: 'var(--tint-warning-row)',
  chip: 'var(--tint-chip)',
} as const

// Typography tokens
export const TYPOGRAPHY = {
  fontFamily:
    "'Archivo Variable', 'Archivo', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
  fontFamilyMono:
    "'JetBrains Mono Variable', 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
  rootFontSize: '16px',
  stretch: {
    condensed: '88%',
    normal: '100%',
  },
  sizes: {
    xs: '0.6875rem',
    sm: '0.75rem',
    md: '0.8125rem',
    base: '0.875rem',
    lg: '0.9375rem',
    xl: '1.0625rem',
    title: '1.25rem',
    brand: '1.5rem',
    score: '2rem',
    clock: '1.625rem',
    mid: '2.25rem',
    readout: '1.125rem',
  },
  weights: {
    normal: 400,
    medium: 500,
    semibold: 600,
    bold: 700,
  },
  lineHeights: {
    tight: 1.15,
    snug: 1.35,
    normal: 1.5,
  },
  letterSpacing: {
    tight: '-0.015em',
    normal: '0',
    wide: '0.02em',
    wider: '0.04em',
  },
} as const

// Spacing scale (padding, gaps, margins)
export const SPACING = {
  '3xs': '0.125rem',
  '2xs': '0.25rem',
  xs: '0.375rem',
  sm: '0.5rem',
  md: '0.75rem',
  lg: '1rem',
  xl: '1.25rem',
  '2xl': '1.5rem',
  '3xl': '2rem',
} as const

export const MOTION = {
  fast: '120ms',
  reduced: '0.01ms',
} as const

// Shared top bar (spec 007 T2). Height = row 1 (padding + control) + row 2
// (padding + slider lanes 18+16+20+14+15) + bottom border, at desktop widths.
export const TOP_BAR = {
  height: '148px',
  // Mobile sticky playback row only: padding 6+6 + row 44 + gap 6 + slider 61 + border 1.
  mobileStickyHeight: '124px',
  paddingX: SPACING.lg,
  paddingY: SPACING.sm,
  gap: SPACING.md,
  gameMaxWidth: '20rem',
  outcomeButtonMaxWidth: '12rem',
  drillLaneHeight: '1.375rem',
} as const

export const RAIL_DRAWER_LABELS = {
  button: 'Venues and events',
  close: 'Close',
} as const

export const TOP_BAR_LABELS = {
  depthPage: 'Match depth',
  comparePage: 'Compare',
  pageAria: 'Page',
  gameAria: 'Game',
  outcomeAria: 'Outcome',
  sectionAria: 'Page sections',
} as const

export const DEPTH_SECTION_LINKS = [
  { id: 'depth', label: 'Depth' },
  { id: 'metrics', label: 'Metrics' },
  { id: 'table', label: 'Table' },
] as const

export const COMPARE_SECTION_LINKS = [
  { id: 'books', label: 'Books' },
  { id: 'heatmaps', label: 'Heatmaps' },
  { id: 'metrics', label: 'Metrics' },
] as const

// Playback
export const SPEEDS = [10, 50, 100, 300, 1000]
export const DEFAULT_SPEED = 100
export const SLIDER_STEP = 1
export const PLAYBACK_COLORS = {
  goalMarker: 'var(--marker-goal)',
  yellowCardMarker: 'var(--marker-yellow)',
  redCardMarker: 'var(--marker-red)',
  otherMarker: 'var(--marker-other)',
  phaseMarker: 'var(--color-muted)',
  bandPre: 'var(--timeline-phase-pre)',
  bandFirstHalf: 'var(--timeline-phase-first-half)',
  bandHalfTime: 'var(--timeline-phase-half-time)',
  bandSecondHalf: 'var(--timeline-phase-second-half)',
  bandPost: 'var(--timeline-phase-post)',
} as const

export const HALFTIME_SHADE = {
  color: 'var(--color-grid)',
  opacity: 0.55,
  stripeColor: 'color-mix(in srgb, var(--color-text) 8%, transparent)',
  stripeWidth: '3px',
  stripeGap: '3px',
} as const

export const PLAYBACK_LAYOUT = {
  padding: `${SPACING.md} ${SPACING.lg}`,
  gap: SPACING.md,
  markerLaneHeight: '16px',
  trackLaneHeight: '20px',
  phaseBandTop: '5px',
  phaseBandHeight: '10px',
  phaseLabelLaneHeight: '14px',
  goalMarkerSize: '10px',
  goalMarkerTop: '3px',
  cardMarkerWidth: '7px',
  cardMarkerHeight: '12px',
  markerRadius: '2px',
  thumbSize: '14px',
  thumbBorderWidth: '2px',
  phaseMarkerPadding: '0 2px',
  clockMinWidth: '5.25rem',
  clockGap: SPACING['2xs'],
  drillChipMaxWidth: '15rem',
} as const

// Shared TimelineSlider lanes / behavior (spec 005)
export const TIMELINE_SLIDER = {
  bubbleLaneHeight: '18px',
  bandLabelLaneHeight: '16px',
  bandLabelMinWidthPct: 5,
  scoreLaneHeight: '15px',
  scoreMinWidthPct: 3,
  shiftStepSeconds: 60,
  stickyZIndex: 10,
} as const

// Linked chart hover (spec 007 T6): one shared hovered second across a page.
export const CHART_HOVER = {
  strokeWidth: 1,
  dash: '4 3',
  readoutOffsetPx: 8,
  walkReadoutWidthPx: 176,
  compareReadoutWidthPx: 168,
  heatmapReadoutWidthPx: 136,
} as const

// Depth controls
export const DEPTH_DOMAINS = ['5c', '10c', '15c', '20c', 'full', 'bounded'] as const
export type DepthDomain = (typeof DEPTH_DOMAINS)[number]
export const DEFAULT_DOMAIN: DepthDomain = '15c'
export const DEPTH_DOMAIN_LABELS: Record<DepthDomain, string> = {
  '5c': '±5c',
  '10c': '±10c',
  '15c': '±15c',
  '20c': '±20c',
  full: 'full [0:100]',
  bounded: 'bounded [5:95]',
}
export const DEPTH_DOMAIN_HALF_WIDTHS: Partial<Record<DepthDomain, number>> = {
  '5c': 5,
  '10c': 10,
  '15c': 15,
  '20c': 20,
}
export const DEPTH_FULL_RANGE: [number, number] = [0, 100]
export const DEPTH_BOUNDED_RANGE: [number, number] = [5, 95]
export const DEFAULT_DEPTH_LOG = false
export const DEPTH_LOG_MIN_USD = 0.01
export const DEPTH_CONTROLS = {
  domainLabel: 'X range',
  logLabel: 'Log',
  logAria: 'Log scale depth (unstacked venue lines)',
  domainAria: 'Depth chart x-axis range',
  linearAria: 'Linear stacked depth',
} as const

export const DEPTH_CHART = {
  height: 400,
  margin: { top: 30, right: 20, bottom: 44, left: 78 },
  xTicks: 6,
  yTicks: 5,
  bandOpacity: 0.55,
  bandStrokeOpacity: 0.9,
  bandStrokeWidth: 0.75,
  aggregateStrokeWidth: 1.6,
  aggregateDash: '5 4',
  venueLineWidth: 1.3,
  medianStrokeWidth: 1.3,
  medianDash: '1.5 4',
  medianOpacity: 0.85,
  gridStrokeWidth: 1,
  axisStrokeWidth: 1,
  tickFontSize: 11,
  axisLabelFontSize: 11,
  titleFontSize: 20,
  legendFontSize: 11,
  legendSwatchSize: 9,
  legendSwatchBorderWidth: '1.5px',
  tickLength: 5,
  xTickLabelOffset: 18,
  xAxisLabelOffset: 35,
  yTickLabelOffset: -10,
  yAxisLabelOffset: 12,
  midGuide: {
    color: THEME_COLORS.accent,
    opacity: 0.45,
    dash: '3 4',
    strokeWidth: 1,
    labelFontSize: 11,
    labelOffsetY: -10,
    labelClamp: 34,
    labelPrefix: 'Mid',
  },
  emptyMinHeight: '360px',
} as const

export const WALK_CHART = {
  height: 158,
  margin: { top: 10, right: 14, bottom: 26, left: 56 },
  noLabelMarginBottom: 10,
  xTicks: 5,
  yTicks: 3,
  contextStrokeWidth: 1.1,
  brightStrokeWidth: 1.6,
  aggregateStrokeWidth: 1.7,
  contextOpacity: 0.28,
  brightOpacity: 0.95,
  aggregateDash: '5 4',
  goalDash: '2 3',
  cappedMarkerSize: 3.5,
  cappedTolerance: 1e-5,
  dotRadius: 3,
  dotStrokeWidth: 1.25,
  headGuideOpacity: 0.4,
  gridStrokeWidth: 1,
  axisStrokeWidth: 1,
  tickLength: 4,
  xTickLabelOffset: 15,
  yTickLabelOffset: -8,
  tickFontSize: 11,
  axisLabelFontSize: 11,
  legendFontSize: 11,
  legendSwatchSize: 9,
  emptyMinHeight: '120px',
  headerPadding: `${SPACING.sm} ${SPACING.lg}`,
  bodyGap: SPACING.xs,
} as const

export const TABLE_CHART = {
  maxHeight: '360px',
  cellPadding: '0.35rem 0.55rem',
  fontSize: TYPOGRAPHY.sizes.md,
  headerFontSize: TYPOGRAPHY.sizes.xs,
  stickyFirstColumnWidth: '152px',
  stickyHeaderSecondRowTop: '1.77rem',
  rowHoverBackground: THEME_TINTS.rowHover,
  swatchSize: 8,
  swatchBorderWidth: '1.5px',
  swatchMarginRight: SPACING.sm,
  missingValue: '—',
  notFillable: 'can’t fill',
  notFillableColor: THEME_COLORS.warning,
  ageSuffix: 's',
  ageFreshThresholdSec: 5,
  ageStaleThresholdSec: 60,
  ageStaleColor: THEME_COLORS.warning,
  headerBackground: THEME_COLORS.panelRaised,
  aggregateBackground: THEME_COLORS.panelRaised,
  aggregateDividerColor: THEME_COLORS.border,
  lineColor: THEME_COLORS.hairline,
} as const

// Filters / defaults
export const LOW_DATA_MIN_ACTIVE_SECONDS = 300
export const DEFAULT_OUTCOME: Outcome = 'home'
export const GAME_QUERY_PARAM = 'game'
export const OUTCOME_QUERY_PARAM = 'outcome'
export const TIME_QUERY_PARAM = 't'
export const DRILL_HALF_WINDOW_MIN = 10
export const DRILL_MEDIAN_BIN_CENTS = 1
export const DRILL_COLORS = {
  chipBackground: 'var(--tint-chip)',
} as const

// Warnings
export const WARNINGS = {
  heading: 'Warnings',
  borderColor: THEME_COLORS.warning,
  backgroundColor: THEME_TINTS.warningRow,
  textColor: THEME_COLORS.warning,
  itemTextColor: THEME_COLORS.text,
  itemRuleWidth: '2px',
  itemPaddingLeft: SPACING.sm,
  fontSize: TYPOGRAPHY.sizes.xs,
  rowGap: SPACING.xs,
  columnGap: SPACING.sm,
} as const
export const TIMELINE_COLORS = {
  activeBackground: DRILL_COLORS.chipBackground,
  futureOpacity: 0.55,
  goal: PLAYBACK_COLORS.goalMarker,
} as const
// Layout
export const LAYOUT = {
  leftPaneWidth: '330px',
  consoleInset: '12px',
  railPaddingX: '18px',
  railPaddingY: '18px',
  railSectionPaddingY: '12px',
  brandTaglineMaxWidth: '34ch',
  notesPaddingX: '18px',
  notesPaddingY: '8px',
  paneGap: '0px',
  panePadding: '0px',
  radius: '8px',
  radiusSm: '5px',
  radiusPill: '999px',
  radiusXs: '3px',
  borderWidth: '1px',
  hairlineWidth: '1px',
  controlHeight: '2rem',
  touchTargetSize: '2.5rem',
  playButtonSize: '2.75rem',
  swatchSize: '9px',
  swatchBorderWidth: '1.5px',
  focusOutlineWidth: '2px',
  focusOutlineOffset: '2px',
  disabledOpacity: 0.45,
  srOnlySize: '1px',
} as const

export const TIMELINE_LAYOUT = {
  minuteWidth: '2.35rem',
  tickSize: '7px',
  tickRadius: LAYOUT.radiusPill,
  rowGap: SPACING.xs,
} as const

// Venue palette (CSS variables resolved from the active theme palette)
export const VENUE_COLORS: Record<string, string> = Object.fromEntries(
  Object.keys(VENUE_COLOR_TOKENS).map((slug) => [slug, `var(--venue-${slug})`]),
)

// Venue list
export const VENUE_LIST = {
  dragOverBackground: DRILL_COLORS.chipBackground,
  lowDataBadgeColor: THEME_COLORS.warning,
  lowDataLabel: 'low data',
  unavailableColor: THEME_COLORS.warning,
  unavailableLabelSuffix: ' not ingested',
  handle: '⋮⋮',
  swatchSize: '9px',
  swatchWidth: '3px',
  swatchHeight: '14px',
  badgePadding: `0.05rem ${SPACING.xs}`,
  hiddenOpacity: 0.4,
  unavailableOpacity: 0.45,
  draggingOpacity: 0.45,
  handleLetterSpacing: '-0.1em',
  rowGap: SPACING.sm,
} as const

// Shared UI labels (sentence case)
export const LABELS = {
  matchMetaLoading: 'Loading match metadata…',
  matchMetaEmpty: 'Select a game to view match details.',
  matchDate: 'Date',
  matchKickoff: 'Kickoff',
  matchFullTime: 'Full time',
  matchUtcNow: 'UTC now',
  matchId: 'Match ID',
  bookLoadingPrefix: 'Loading',
  bookLoadingSuffix: 'book…',
  bookLoadedSuffix: 'book loaded',
  rowsSuffix: 'rows',
  timelineHeading: 'Events',
  timelineCountSuffix: 'events',
  timelineEmpty: 'No timeline events in window.',
  venuesHeading: 'Venues',
  venuesShownSuffix: 'shown',
  venuesEmpty: 'No venues loaded.',
  reset: 'Reset',
  depthTitlePrefix: 'Market depth',
  depthMidLabel: 'Mid',
  depthMedianHint: 'dotted = pre-event median',
  depthXAxis: 'Price (cents)',
  depthYAxis: 'Cumulative notional (USD)',
  depthEmptyLoading: 'Loading order book…',
  depthEmptyNone: 'No order book data',
  depthLegendAggregate: 'Aggregate',
  depthLegendMedian: 'Pre-event median',
  walkEmptyLoading: 'Loading order book…',
  walkEmptyNone: 'No order book data',
  tableTitlePrefix: 'Metrics at',
  tableVenuesSuffix: 'venues',
  tableEmptyLoading: 'Loading order book…',
  tableEmptyNone: 'No order book data',
  tableVenueColumn: 'Venue',
  tableAgeColumn: 'Age',
  tableBuyGroup: 'Buy',
  tableSellGroup: 'Sell',
  playbackPlayAria: 'Play',
  playbackPauseAria: 'Pause',
  playbackPlayTitle: 'Play (Space)',
  playbackPauseTitle: 'Pause (Space)',
  speedAria: 'Playback speed',
  speedTitle: 'Match seconds per real second',
  sliderAria: 'Match timeline',
  drilledPrefix: '× drilled:',
  drillExitTitle: 'Exit drill-down',
  clockPreMatch: 'Pre-match',
  clockPre: 'Pre',
  clockFirstHalf: '1H',
  clockHalfTime: 'Half-time',
  clockHalfTimeShort: 'HT',
  clockSecondHalf: '2H',
  clockFullTime: 'Full time',
  clockFullTimeShort: 'FT',
} as const

export const WALK_METRIC_TITLES = {
  buySlip10: 'Buy slippage, $10',
  buySlip100: 'Buy slippage, $100',
  buySlip1000: 'Buy slippage, $1,000',
  sellSlip10: 'Sell slippage, $10',
  sellSlip100: 'Sell slippage, $100',
  sellSlip1000: 'Sell slippage, $1,000',
  spread10: 'Spread, $10',
  liq5c: 'Liquidity, ±5¢',
  mid: 'Mid price',
} as const

export const TABLE_COLUMN_TITLES = {
  mid: 'Mid',
  spread: 'Spread',
  liq5c: 'Liq ±5¢',
  usd10: '$10',
  usd100: '$100',
  usd1000: '$1,000',
} as const

// Comparison page defaults (spec 002)
export const COMPARE_DEFAULT_GAME = 'liverpool-vs-tottenham'
export const COMPARE_DEFAULT_VENUE_A = 'polymarket'
export const COMPARE_DEFAULT_VENUE_B = 'hyperliquid'
export const COMPARE_OUTCOMES = ['home', 'draw', 'away'] as const
export const COMPARE_SPEEDS = [10, 50, 100, 300, 1000] as const
export const COMPARE_DEFAULT_SPEED = 100
export const COMPARE_ZOOM_OPTIONS = [600, 120, 30] as const
export const COMPARE_DEFAULT_ZOOM = 600
export const COMPARE_MIN_WINDOW_SPAN = 30

export const COMPARE_TIMELINE_COLORS = {
  pre: 'var(--timeline-phase-pre)',
  firstHalf: 'var(--timeline-phase-first-half)',
  halfTime: 'var(--timeline-phase-half-time)',
  secondHalf: 'var(--timeline-phase-second-half)',
  post: 'var(--timeline-phase-post)',
  score: {
    draw: 'var(--timeline-score-draw)',
    lead: 'var(--timeline-score-lead)',
    drawText: 'var(--timeline-score-draw-text)',
    leadText: 'var(--timeline-score-lead-text)',
  },
  track: 'var(--timeline-track)',
  fill: 'var(--timeline-fill)',
} as const

export const COMPARE_TIMELINE_LABELS = {
  window: 'Window',
  venueA: 'Venue A',
  venueB: 'Venue B',
  zoomAria: 'Event zoom',
  fullMatch: 'Full match',
  rangeStart: 'Range start',
  rangeEnd: 'Range end',
  scrubberAria: 'Time',
  scrubberAriaValue: 'Match time',
  windowLabel: 'Match window',
} as const

export const COMPARE_EVENTS_LABELS = {
  sidebarAria: 'Match events',
  heading: 'Events',
  countSuffix: 'events',
  minorToggle: 'Yellows & subs',
  listAria: 'Timeline events',
} as const

// Comparison order books (T4)
export const COMPARE_DEPTH_RANGES = ['mid5', 'mid10', 'mid25', '0-100', '5-95', '10-90'] as const
export type CompareDepthRange = (typeof COMPARE_DEPTH_RANGES)[number]
export const COMPARE_DEFAULT_DEPTH_RANGE: CompareDepthRange = '10-90'
export const COMPARE_DEPTH_RANGE_LABELS: Record<CompareDepthRange, string> = {
  mid5: 'Mid ±5¢',
  mid10: 'Mid ±10¢',
  mid25: 'Mid ±25¢',
  '0-100': '0–100¢',
  '5-95': '5–95¢',
  '10-90': '10–90¢',
}
export const COMPARE_DEPTH_UNITS = ['shares', 'usd'] as const
export type CompareDepthUnit = (typeof COMPARE_DEPTH_UNITS)[number]
export const COMPARE_DEFAULT_DEPTH_UNIT: CompareDepthUnit = 'shares'
export const COMPARE_DEPTH_UNIT_LABELS: Record<CompareDepthUnit, string> = {
  shares: 'Shares',
  usd: 'USD',
}
export const COMPARE_BOOKS_LABELS = {
  controlsAria: 'Order book display controls',
  ladderToggle: 'Order book ladder',
  depthRange: 'Depth range',
  depthRangeAria: 'Depth chart range',
  depthUnit: 'Depth unit',
  depthUnitAria: 'Depth chart unit',
  heatmapFull: 'Heatmap 0–100¢',
  depthCaption: 'cumulative shares',
  depthCaptionUsd: 'cumulative USD',
  refCaption: 'dotted: 1 min before event',
  priceColumn: 'Price (¢)',
  sharesColumn: 'Shares',
  totalColumn: 'Total sh',
  usdColumn: 'USD',
  cumulativeUsdColumn: 'Cum USD',
  midSuffix: 'mid',
  noBook: 'No two-sided book',
  bidPctPrefix: 'Bids',
  askPctPrefix: 'Asks',
  emptyPanel: 'No order book data',
} as const
export const COMPARE_BOOKS = {
  chartHeight: 200,
  margin: { left: 52, right: 6, top: 12, bottom: 22 },
  yMaxPadding: 1.08,
  ladderRows: 9,
  areaFillOpacity: 0.4,
  refDash: '2 3',
} as const

// Comparison liquidity heatmap (T5)
export const COMPARE_HEATMAP = {
  width: 700,
  height: 200,
  binCount: 101,
  autoPadCents: 8,
  alphaScale: 2.2,
  labelWidth: '40px',
} as const
export const COMPARE_HEATMAP_LABELS = {
  titleSuffix: 'depth heatmap (price ¢)',
  titleRange: 'range',
  caption: 'Green bids, red asks. Stronger = more $ (log scale).',
  empty: 'No order book data',
  canvasAria: 'order book depth heatmap',
  bidLevels: 'Bid levels',
  askLevels: 'Ask levels',
  totalLevels: 'Total levels',
  noValue: '—',
} as const

// Comparison metric charts (T6)
export const COMPARE_CHART = {
  height: 140,
  margin: { left: 52, right: 6, top: 8, bottom: 22 },
  noLabelMarginBottom: 10,
  marksTop: 34,
  pathSampleLimit: 1200,
  domainSampleLimit: 600,
  tickPixels: 80,
  tickMinGap: 52,
  tickLabelCharPx: 7,
  tickLabelGapPx: 4,
  markCellPixels: 7,
  markRowHeight: 10,
  headRadius: 3.5,
  axisSteps: [10, 15, 30, 60, 120, 300, 600, 900, 1800],
  lineWidth: 1.5,
  slipWidths: [1, 1.5, 2.25],
  contextOpacity: 0.4,
  currentOpacity: 0.5,
  domain: {
    priceLowQuantile: 0.005,
    priceHighQuantile: 0.995,
    pricePad: 1,
    nonNegativeQuantile: 0.98,
    nonNegativePad: 1.15,
    fallbackMax: 1,
  },
} as const
export const COMPARE_CHART_LABELS = {
  priceTitle: 'Best ask / mid / best bid (¢)',
  spreadTitle: 'Spread (¢)',
  liquidityTitle: 'Liquidity within 5¢ of mid ($)',
  buySlippageTitle: 'Buy slippage from mid (¢), ✕ can’t fill',
  sellSlippageTitle: 'Sell slippage from mid (¢), ✕ can’t fill',
  ask: 'Ask',
  mid: 'Mid',
  bid: 'Bid',
  spread: 'Spread',
  liquidity: 'Liquidity',
  size10: '$10',
  size100: '$100',
  size1000: '$1000',
  na: 'n/a',
  cantFill: '✕ can’t fill',
  referencePrefix: '1 min before: ',
  sectionAria: 'Metric charts',
} as const

// Comparison layout tokens
export const COMPARE_LAYOUT = {
  shellPadding: '12px',
  bodyGap: '16px',
  sidebarWidth: '12rem',
  stickyTop: '132px',
  mobileBreakpoint: 767,
  cardRadius: '0.75rem',
  controlRadius: '0.5rem',
  bodyFontSize: '13px',
  headingSize: '14px',
  titleSize: '18px',
} as const

// Comparison export (T8)
export const COMPARE_EXPORT = {
  fps: 10,
  lengths: [15, 30, 60],
  defaultLength: 30,
  maxWidth: 1920,
  maxArea: 8_000_000,
  maxHeight: 4096,
  bitrate: 6_000_000,
  codec: 'avc1.640033',
  keyFrameInterval: 30,
  filenameBase: 'compare-replay',
  mimeType: 'video/mp4',
} as const
export const COMPARE_EXPORT_LABELS = {
  statusAria: 'Export status',
  lengthAria: 'Video length',
  secondsSuffix: 's',
  exportButton: 'Export video',
  cancelButton: 'Cancel',
  saveButton: 'Save',
  exports: 'Exports',
  unsupported: 'This browser cannot encode video. Try desktop Chrome or Edge.',
  cancelled: 'Export cancelled.',
  ready: 'Ready. Press Save.',
  saved: 'Saved.',
  renderingPrefix: 'Rendering ',
  failedPrefix: 'Export failed: ',
  notSavedPrefix: 'Not saved (',
  notSavedSuffix: '). Press Save to retry.',
} as const
export const COMPARE_EXPORT_STYLE = {
  maxEmbeddedFonts: 8,
  latinUnicodeHints: ['U+0000-00FF', 'U+0000-00FF'],
  snapshotRemoveSelector: '[data-compare-export],[data-chart-hover]',
} as const
