import { COMPARE_CHART, WALK_METRIC_TITLES } from '../shared/constants'
import type { BookRow } from '../shared/types'
import { quantileSorted } from './compareCharts'

export type WalkMetricKey =
  | 'buy_slip_10_c'
  | 'buy_slip_100_c'
  | 'buy_slip_1000_c'
  | 'sell_slip_10_c'
  | 'sell_slip_100_c'
  | 'sell_slip_1000_c'
  | 'spread_10_c'
  | 'liq_5c_usd'
  | 'mid_c'

export type WalkMetricUnit = 'cents' | 'usd'
export type WalkMetricGroup = 'buy' | 'sell' | 'other'
export type WalkColumn = 'left' | 'right'

export interface WalkMetricDef {
  key: WalkMetricKey
  group: WalkMetricGroup
  column: WalkColumn
  title: string
  unit: WalkMetricUnit
}

export const WALK_METRICS: readonly WalkMetricDef[] = [
  {
    key: 'buy_slip_10_c',
    group: 'buy',
    column: 'left',
    title: WALK_METRIC_TITLES.buySlip10,
    unit: 'cents',
  },
  {
    key: 'buy_slip_100_c',
    group: 'buy',
    column: 'left',
    title: WALK_METRIC_TITLES.buySlip100,
    unit: 'cents',
  },
  {
    key: 'buy_slip_1000_c',
    group: 'buy',
    column: 'left',
    title: WALK_METRIC_TITLES.buySlip1000,
    unit: 'cents',
  },
  {
    key: 'sell_slip_10_c',
    group: 'sell',
    column: 'right',
    title: WALK_METRIC_TITLES.sellSlip10,
    unit: 'cents',
  },
  {
    key: 'sell_slip_100_c',
    group: 'sell',
    column: 'right',
    title: WALK_METRIC_TITLES.sellSlip100,
    unit: 'cents',
  },
  {
    key: 'sell_slip_1000_c',
    group: 'sell',
    column: 'right',
    title: WALK_METRIC_TITLES.sellSlip1000,
    unit: 'cents',
  },
  {
    key: 'spread_10_c',
    group: 'other',
    column: 'left',
    title: WALK_METRIC_TITLES.spread10,
    unit: 'cents',
  },
  {
    key: 'liq_5c_usd',
    group: 'other',
    column: 'right',
    title: WALK_METRIC_TITLES.liq5c,
    unit: 'usd',
  },
  {
    key: 'mid_c',
    group: 'other',
    column: 'left',
    title: WALK_METRIC_TITLES.mid,
    unit: 'cents',
  },
]

export interface WalkVenueRef {
  index: number
  slug: string
  label: string
  color: string
  dashed: boolean
}

export interface WalkSeries {
  slug: string
  label: string
  color: string
  dashed: boolean
  /** Value per second; NaN marks missing / not-fillable. */
  values: Float32Array
}

export interface WalkMetricData {
  metric: WalkMetricDef
  series: WalkSeries[]
  hasData: boolean
}

export function metricValue(row: BookRow | null, key: WalkMetricKey): number | null {
  if (!row) return null
  const value = row[key]
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

/** Build one time series per venue (plus aggregate) for every walk metric. */
export function buildWalkDatasets(
  nSeconds: number,
  venues: WalkVenueRef[],
  rowAt: (venueIndex: number, t: number) => BookRow | null,
): WalkMetricData[] {
  const length = Math.max(0, nSeconds)
  const valuesByMetric = WALK_METRICS.map(() =>
    venues.map(() => {
      const values = new Float32Array(length)
      values.fill(Number.NaN)
      return values
    }),
  )

  for (let v = 0; v < venues.length; v += 1) {
    const venue = venues[v]
    for (let t = 0; t < length; t += 1) {
      const row = rowAt(venue.index, t)
      if (!row) continue
      for (let m = 0; m < WALK_METRICS.length; m += 1) {
        const value = metricValue(row, WALK_METRICS[m].key)
        if (value !== null) valuesByMetric[m][v][t] = value
      }
    }
  }

  return WALK_METRICS.map((metric, m) => {
    let hasData = false
    for (const seriesValues of valuesByMetric[m]) {
      for (let t = 0; t < length; t += 1) {
        if (Number.isFinite(seriesValues[t])) hasData = true
      }
    }
    return {
      metric,
      series: venues.map((venue, v) => ({
        slug: venue.slug,
        label: venue.label,
        color: venue.color,
        dashed: venue.dashed,
        values: valuesByMetric[m][v],
      })),
      hasData,
    }
  })
}

export type WalkDomainKind = 'price' | 'nonNegative' | 'signed'

export function walkDomainKind(key: WalkMetricKey): WalkDomainKind {
  if (key === 'mid_c') return 'price'
  if (key === 'spread_10_c') return 'signed'
  return 'nonNegative'
}

/** Capped y domain over the visible range, same quantiles as the compare charts. */
export function computeWalkDomain(
  key: WalkMetricKey,
  seriesValues: readonly Float32Array[],
  from: number,
  to: number,
): [number, number] {
  const kind = walkDomainKind(key)
  const cfg = COMPARE_CHART.domain
  const start = Math.round(from)
  const end = Math.round(to)
  const step = Math.max(1, Math.floor(Math.max(0, end - start) / COMPARE_CHART.domainSampleLimit))
  const sampled: number[] = []
  for (const values of seriesValues) {
    const last = Math.min(values.length - 1, end)
    for (let t = Math.max(0, start); t <= last; t += step) {
      const value = values[t]
      if (Number.isFinite(value)) sampled.push(value)
    }
  }
  sampled.sort((a, b) => a - b)
  if (kind === 'price') {
    const lowQ = quantileSorted(sampled, cfg.priceLowQuantile) ?? 1
    const highQ = quantileSorted(sampled, cfg.priceHighQuantile) ?? 99
    const lo = Math.max(0, lowQ - cfg.pricePad)
    const hi = Math.min(100, highQ + cfg.pricePad)
    return hi > lo ? [lo, hi] : [0, 100]
  }
  if (kind === 'nonNegative') {
    const q = quantileSorted(sampled, cfg.nonNegativeQuantile) ?? cfg.fallbackMax
    const max = Math.max(q, cfg.fallbackMax) * cfg.nonNegativePad
    return [0, max > 0 ? max : cfg.fallbackMax]
  }
  if (sampled.length === 0) return [-1, 1]
  const lowQ = quantileSorted(sampled, cfg.priceLowQuantile) ?? 0
  const highQ = quantileSorted(sampled, cfg.priceHighQuantile) ?? 1
  const lo = Math.min(0, lowQ - cfg.pricePad)
  const hi = Math.max(0, highQ + cfg.pricePad)
  return hi > lo ? [lo, hi] : [-1, 1]
}

function pathNumber(value: number): string {
  return value.toFixed(1)
}

/**
 * Build an SVG line path for a per-second series. Missing values break the line.
 * Consecutive equal values are collapsed to a single horizontal segment endpoint.
 */
export function buildWalkPath(
  values: Float32Array,
  x: (t: number) => number,
  y: (value: number) => number,
  startT = 0,
  endT = values.length - 1,
): string {
  const parts: string[] = []
  let open = false
  let runStart = -1
  let runValue = 0
  let lastFiniteT = -1

  const closeRun = () => {
    if (open && lastFiniteT > runStart) {
      parts.push(`L${pathNumber(x(lastFiniteT))} ${pathNumber(y(runValue))}`)
    }
    open = false
  }

  const from = Math.max(0, startT)
  const to = Math.min(values.length - 1, endT)
  for (let t = from; t <= to; t += 1) {
    const value = values[t]
    if (!Number.isFinite(value)) {
      closeRun()
      continue
    }

    if (!open) {
      parts.push(`M${pathNumber(x(t))} ${pathNumber(y(value))}`)
      open = true
      runStart = t
      runValue = value
      lastFiniteT = t
      continue
    }

    if (value !== runValue) {
      if (t - 1 > runStart) {
        parts.push(`L${pathNumber(x(t - 1))} ${pathNumber(y(runValue))}`)
      }
      parts.push(`L${pathNumber(x(t))} ${pathNumber(y(value))}`)
      runStart = t
      runValue = value
    }
    lastFiniteT = t
  }

  closeRun()
  return parts.join('')
}

function formatUsd(value: number, compact: boolean): string {
  const abs = Math.abs(value)
  if (abs === 0) return '$0'
  if (abs >= 1_000_000) return `$${(value / 1_000_000).toFixed(compact ? 1 : 2)}M`
  if (abs >= 1_000) return `$${(value / 1_000).toFixed(compact ? 1 : 2)}k`
  if (abs >= 10) return `$${value.toFixed(compact ? 0 : 1)}`
  return `$${value.toFixed(compact ? 2 : 2)}`
}

function cents(value: number, digits: number): string {
  const core = value.toFixed(digits)
  return Number(core) === 0 ? '0¢' : `${core}¢`
}

function formatCents(value: number, compact: boolean): string {
  const abs = Math.abs(value)
  if (abs === 0) return '0¢'
  if (compact) {
    if (abs >= 10) return cents(value, 1)
    if (abs >= 1) return cents(value, 2)
    return cents(value, 3)
  }
  if (abs >= 10) return cents(value, 1)
  if (abs >= 1) return cents(value, 2)
  return cents(value, 3)
}

export function formatWalkValue(value: number, unit: WalkMetricUnit, compact = false): string {
  return unit === 'usd' ? formatUsd(value, compact) : formatCents(value, compact)
}

export function formatWalkTick(value: number, unit: WalkMetricUnit, ticks: number[]): string {
  if (unit === 'usd') return formatUsd(value, true)
  const step = ticks.length > 1 ? Math.abs(ticks[1] - ticks[0]) : 1
  const digits = step >= 10 ? 0 : step >= 1 ? 1 : step >= 0.1 ? 2 : 3
  return cents(value, digits)
}
