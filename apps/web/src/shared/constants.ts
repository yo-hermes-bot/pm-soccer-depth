import type { Outcome } from './types'

export const APP_TITLE = 'Soccer Prediction-Market Depth Visualizer'

// Data endpoints (Vite serves data/processed under /data)
export const DATA_BASE_PATH = '/data'
export const PROCESSED_INDEX_URL = `${DATA_BASE_PATH}/index.json`
export const processedMetaUrl = (slug: string) => `${DATA_BASE_PATH}/${slug}/meta.json`
export const processedOutcomeUrl = (slug: string, outcome: Outcome) =>
  `${DATA_BASE_PATH}/${slug}/${outcome}.parquet`

// Playback
export const SPEEDS = [10, 50, 100, 300, 1000]
export const DEFAULT_SPEED = 100
export const SLIDER_STEP = 1
export const PLAYBACK_COLORS = {
  goalMarker: '#FFFFFF',
  yellowCardMarker: '#F0E442',
  redCardMarker: '#EF5350',
  phaseMarker: '#9AA4B2',
  bandPre: '#1A1F2B',
  bandFirstHalf: '#1D2433',
  bandHalfTime: '#2A2F3A',
  bandSecondHalf: '#1D2433',
  bandPost: '#1A1F2B',
} as const

export const HALFTIME_SHADE = {
  color: PLAYBACK_COLORS.bandHalfTime,
  opacity: 0.75,
  stripeColor: 'rgba(230, 230, 230, 0.08)',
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
  height: 380,
  margin: { top: 28, right: 20, bottom: 40, left: 68 },
  xTicks: 6,
  yTicks: 5,
  bandOpacity: 0.55,
  bandStrokeOpacity: 0.9,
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
  titleFontSize: 13,
  legendFontSize: 11,
  legendSwatchSize: 9,
} as const

export const WALK_CHART = {
  height: 156,
  margin: { top: 10, right: 14, bottom: 24, left: 58 },
  xTicks: 5,
  yTicks: 3,
  contextStrokeWidth: 1.1,
  brightStrokeWidth: 1.6,
  aggregateStrokeWidth: 1.7,
  contextOpacity: 0.28,
  brightOpacity: 0.95,
  aggregateDash: '5 4',
  dotRadius: 3,
  dotStrokeWidth: 1.25,
  headGuideOpacity: 0.4,
  gridStrokeWidth: 1,
  axisStrokeWidth: 1,
  tickFontSize: 10,
  axisLabelFontSize: 10,
  legendFontSize: 11,
  legendSwatchSize: 9,
} as const

export const TABLE_CHART = {
  maxHeight: '360px',
  cellPadding: '0.35rem 0.55rem',
  fontSize: '0.75rem',
  headerFontSize: '0.7rem',
  stickyFirstColumnWidth: '150px',
  rowHoverOpacity: 0.35,
  swatchSize: 8,
  missingValue: '—',
  notFillable: 'not fillable',
  ageSuffix: 's',
  ageFreshThresholdSec: 5,
  ageStaleThresholdSec: 60,
  ageStaleColor: '#E6A23C',
} as const

// Filters / defaults
export const LOW_DATA_MIN_ACTIVE_SECONDS = 300
export const DEFAULT_OUTCOME: Outcome = 'home'
export const DRILL_HALF_WINDOW_MIN = 10
export const DRILL_MEDIAN_BIN_CENTS = 1
export const DRILL_COLORS = {
  chipBorder: '#56B4E9',
  chipBackground: '#152433',
} as const

// Outcome toggle
export const OUTCOME_TOGGLE = {
  activeBorder: DRILL_COLORS.chipBorder,
  activeBackground: DRILL_COLORS.chipBackground,
  disabledOpacity: 0.4,
  loadingLabel: 'Loading…',
} as const

// Warnings
export const WARNINGS = {
  heading: 'Warnings',
  borderColor: '#E6A23C',
  backgroundColor: 'rgba(230, 162, 60, 0.1)',
  textColor: '#E6A23C',
} as const
export const TIMELINE_COLORS = {
  activeBorder: DRILL_COLORS.chipBorder,
  activeBackground: DRILL_COLORS.chipBackground,
  playedBorder: DRILL_COLORS.chipBorder,
  playedBackground: 'rgba(86, 180, 233, 0.08)',
  futureOpacity: 0.6,
  goal: PLAYBACK_COLORS.goalMarker,
  card: PLAYBACK_COLORS.yellowCardMarker,
  var: PLAYBACK_COLORS.redCardMarker,
  hoverBackground: 'rgba(230, 230, 230, 0.06)',
} as const

// Venue palette (Okabe-Ito, colorblind-safe)
export const VENUE_COLORS: Record<string, string> = {
  polymarket: '#0072B2',
  hyperliquid: '#009E73',
  pascal: '#E69F00',
  magicmarkets: '#D55E00',
  predictfun: '#56B4E9',
  sxbet: '#CC79A7',
  limitless: '#F0E442',
  pred: '#999999',
  all: '#FFFFFF',
}

// Theme
export const THEME_COLORS = {
  background: '#0B0E14',
  panel: '#131722',
  text: '#E6E6E6',
  muted: '#9AA4B2',
  grid: '#2A2F3A',
  bid: '#26A69A',
  ask: '#EF5350',
} as const

// Venue list
export const VENUE_LIST = {
  dragOverBorder: DRILL_COLORS.chipBorder,
  dragOverBackground: DRILL_COLORS.chipBackground,
  lowDataBadgeColor: '#E6A23C',
  lowDataLabel: 'low data',
  unavailableColor: '#E6A23C',
  unavailableLabelSuffix: ' not ingested',
  handle: '⋮⋮',
} as const

// Layout
export const LAYOUT = {
  leftPaneWidth: '340px',
  paneGap: '12px',
  panePadding: '16px',
  radius: '8px',
} as const
