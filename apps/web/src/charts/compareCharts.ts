import {
  COMPARE_CHART,
  COMPARE_CHART_LABELS,
  THEME_COLORS,
  VENUE_COLORS,
} from '../shared/constants'
import type { BookRow } from '../shared/types'

export type CompareSlipSide = 'buy' | 'sell'
export type CompareSlipSize = 10 | 100 | 1000
export type CompareChartRowKey =
  | 'price'
  | 'spread'
  | 'liquidity'
  | 'buySlippage'
  | 'sellSlippage'
export type CompareChartDomainMode = 'price' | 'nonNegative'
export type CompareChartValueFormat = 'cents' | 'usd'

export interface CompareChartSeries {
  key: string
  label: string
  color: string
  value: (row: BookRow | null) => number | null
  unfillable?: (row: BookRow | null) => boolean
}

export interface CompareChartRow {
  key: CompareChartRowKey
  title: string
  format: CompareChartValueFormat
  domainMode: CompareChartDomainMode
  isLiquidity?: boolean
  series: CompareChartSeries[]
}

function finite(value: number | null | undefined): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

function hasSideLevels(row: BookRow, side: CompareSlipSide): boolean {
  const prices = side === 'buy' ? row.ask_px_micros : row.bid_px_micros
  const sizes = side === 'buy' ? row.ask_sz_micros : row.bid_sz_micros
  if (!prices || !sizes) return false
  const count = Math.min(prices.length, sizes.length)
  for (let i = 0; i < count; i += 1) {
    if (Number(prices[i]) > 0 && Number(sizes[i]) > 0) return true
  }
  return false
}

/** Slippage measured from mid: touch distance to mid + parquet relative walk. */
export function slipFromMid(
  row: BookRow | null,
  side: CompareSlipSide,
  size: CompareSlipSize,
): number | null {
  if (!row) return null
  const mid = finite(row.mid_c)
  const touch = finite(side === 'buy' ? row.best_ask_c : row.best_bid_c)
  if (mid == null || touch == null) return null
  const key = `${side}_slip_${size}_c` as
    | 'buy_slip_10_c'
    | 'buy_slip_100_c'
    | 'buy_slip_1000_c'
    | 'sell_slip_10_c'
    | 'sell_slip_100_c'
    | 'sell_slip_1000_c'
  const walk = finite(row[key])
  if (walk == null) return null
  return Math.abs(touch - mid) + walk
}

export function isSlipUnfillable(
  row: BookRow | null,
  side: CompareSlipSide,
  size: CompareSlipSize,
): boolean {
  if (!row) return false
  if (slipFromMid(row, side, size) != null) return false
  return hasSideLevels(row, side)
}

function makeSlipSeries(side: CompareSlipSide): CompareChartSeries[] {
  const sizes: CompareSlipSize[] = [10, 100, 1000]
  const labels = [
    COMPARE_CHART_LABELS.size10,
    COMPARE_CHART_LABELS.size100,
    COMPARE_CHART_LABELS.size1000,
  ]
  return sizes.map((size, index) => ({
    key: `${side}-${size}`,
    label: labels[index],
    color: 'var(--color-chart-mid)',
    value: (row) => slipFromMid(row, side, size),
    unfillable: (row) => isSlipUnfillable(row, side, size),
  }))
}

export interface ResolvedCompareSeries {
  key: string
  label: string
  lineColor: string
  textColor: string
  strokeWidth: number
}

/** Per-venue line/text colours and widths for one chart row (spec 007 T4). */
export function resolveCompareSeries(
  rowDef: CompareChartRow,
  venueSlug: string,
): ResolvedCompareSeries[] {
  const venue = VENUE_COLORS[venueSlug]
  if (rowDef.key === 'price') {
    return rowDef.series.map((series) => {
      if (series.key === 'ask') {
        return {
          key: series.key,
          label: series.label,
          lineColor: series.color,
          textColor: 'var(--color-ask-text)',
          strokeWidth: COMPARE_CHART.lineWidth,
        }
      }
      if (series.key === 'bid') {
        return {
          key: series.key,
          label: series.label,
          lineColor: series.color,
          textColor: 'var(--color-bid-text)',
          strokeWidth: COMPARE_CHART.lineWidth,
        }
      }
      return {
        key: series.key,
        label: series.label,
        lineColor: series.color,
        textColor: series.color,
        strokeWidth: COMPARE_CHART.lineWidth,
      }
    })
  }
  if (rowDef.key === 'spread' || rowDef.key === 'liquidity') {
    const color = venue ?? THEME_COLORS.muted
    return rowDef.series.map((series) => ({
      key: series.key,
      label: series.label,
      lineColor: color,
      textColor: color,
      strokeWidth: COMPARE_CHART.lineWidth,
    }))
  }
  const lines = venue
    ? [
        `var(--venue-${venueSlug}-slip-light)`,
        venue,
        `var(--venue-${venueSlug}-slip-strong)`,
      ]
    : [THEME_COLORS.muted, THEME_COLORS.muted, THEME_COLORS.muted]
  return rowDef.series.map((series, index) => ({
    key: series.key,
    label: series.label,
    lineColor: lines[index] ?? THEME_COLORS.muted,
    textColor: THEME_COLORS.text,
    strokeWidth: COMPARE_CHART.slipWidths[index] ?? COMPARE_CHART.lineWidth,
  }))
}

export function getCompareChartRows(): CompareChartRow[] {
  return [
    {
      key: 'price',
      title: COMPARE_CHART_LABELS.priceTitle,
      format: 'cents',
      domainMode: 'price',
      series: [
        {
          key: 'ask',
          label: COMPARE_CHART_LABELS.ask,
          color: 'var(--color-chart-ask)',
          value: (row) => finite(row?.best_ask_c),
        },
        {
          key: 'mid',
          label: COMPARE_CHART_LABELS.mid,
          color: 'var(--color-chart-mid)',
          value: (row) => finite(row?.mid_c),
        },
        {
          key: 'bid',
          label: COMPARE_CHART_LABELS.bid,
          color: 'var(--color-chart-bid)',
          value: (row) => finite(row?.best_bid_c),
        },
      ],
    },
    {
      key: 'spread',
      title: COMPARE_CHART_LABELS.spreadTitle,
      format: 'cents',
      domainMode: 'nonNegative',
      series: [
        {
          key: 'spread',
          label: COMPARE_CHART_LABELS.spread,
          color: 'var(--color-chart-mid)',
          value: (row) => {
            const bid = finite(row?.best_bid_c)
            const ask = finite(row?.best_ask_c)
            return bid == null || ask == null ? null : ask - bid
          },
        },
      ],
    },
    {
      key: 'liquidity',
      title: COMPARE_CHART_LABELS.liquidityTitle,
      format: 'usd',
      domainMode: 'nonNegative',
      isLiquidity: true,
      series: [
        {
          key: 'liquidity',
          label: COMPARE_CHART_LABELS.liquidity,
          color: 'var(--color-chart-mid)',
          value: (row) => (row?.mid_c == null ? null : finite(row?.liq_5c_usd)),
        },
      ],
    },
    {
      key: 'buySlippage',
      title: COMPARE_CHART_LABELS.buySlippageTitle,
      format: 'cents',
      domainMode: 'nonNegative',
      series: makeSlipSeries('buy'),
    },
    {
      key: 'sellSlippage',
      title: COMPARE_CHART_LABELS.sellSlippageTitle,
      format: 'cents',
      domainMode: 'nonNegative',
      series: makeSlipSeries('sell'),
    },
  ]
}

export function quantileSorted(sorted: number[], q: number): number | null {
  if (sorted.length === 0) return null
  if (sorted.length === 1) return sorted[0]
  const pos = (sorted.length - 1) * q
  const lower = Math.floor(pos)
  const upper = Math.ceil(pos)
  if (lower === upper) return sorted[lower]
  return sorted[lower] + (sorted[upper] - sorted[lower]) * (pos - lower)
}

export type CompareRowAt = (venueIndex: number, t: number) => BookRow | null

/** Shared y domain per metric row across both venues within the current window. */
export function computeCompareChartDomain(
  rowDef: CompareChartRow,
  rowAt: CompareRowAt,
  venueIndices: (number | null)[],
  windowStart: number,
  windowEnd: number,
): [number, number] {
  const start = Math.round(windowStart)
  const end = Math.round(windowEnd)
  if (end < start) return rowDef.domainMode === 'price' ? [0, 100] : [0, 1.15]
  const step = Math.max(
    1,
    Math.floor((end - start) / COMPARE_CHART.domainSampleLimit),
  )
  const all: number[] = []
  for (const venueIndex of venueIndices) {
    if (venueIndex == null) continue
    for (let t = start; t <= end; t += step) {
      const row = rowAt(venueIndex, t)
      for (const series of rowDef.series) {
        const value = series.value(row)
        if (value != null) all.push(value)
      }
    }
  }
  all.sort((a, b) => a - b)
  const cfg = COMPARE_CHART.domain
  if (rowDef.domainMode === 'price') {
    const lowQ = quantileSorted(all, cfg.priceLowQuantile) ?? 1
    const highQ = quantileSorted(all, cfg.priceHighQuantile) ?? 99
    const lo = Math.max(0, lowQ - cfg.pricePad)
    const hi = Math.min(100, highQ + cfg.pricePad)
    return hi > lo ? [lo, hi] : [0, 100]
  }
  const q = quantileSorted(all, cfg.nonNegativeQuantile) ?? cfg.fallbackMax
  const max = (q || cfg.fallbackMax) * cfg.nonNegativePad
  return [0, max > 0 ? max : cfg.fallbackMax]
}

export interface CompareChartSample {
  t: number
  values: (number | null)[]
}

export function getCompareChartTimes(
  windowStart: number,
  windowEnd: number,
): number[] {
  const start = Math.round(windowStart)
  const end = Math.round(windowEnd)
  if (end < start) return []
  const step = Math.max(
    1,
    Math.floor((end - start) / COMPARE_CHART.pathSampleLimit),
  )
  const times: number[] = []
  for (let t = start; t <= end; t += step) times.push(t)
  return times
}

export function sampleCompareChart(
  series: CompareChartSeries[],
  rowAt: CompareRowAt,
  venueIndex: number | null,
  times: number[],
): CompareChartSample[] {
  if (venueIndex == null) {
    return times.map((t) => ({ t, values: series.map(() => null) }))
  }
  return times.map((t) => {
    const row = rowAt(venueIndex, t)
    return { t, values: series.map((item) => item.value(row)) }
  })
}

export function compareAxisTickLabel(
  sec: number,
  phases: ReturnType<typeof import('../shared/compare').getPhaseTimes>,
): string {
  const formatMs = (d: number) => {
    const safe = Math.max(0, Math.floor(d))
    return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, '0')}`
  }
  if (!phases) return formatMs(sec)
  const { kickoff, halfTime, secondHalf, fullTime } = phases
  if (sec > halfTime && sec < secondHalf) return 'HT'
  if (sec >= secondHalf && sec <= fullTime && sec - secondHalf <= 2700) {
    return formatMs(2700 + sec - secondHalf)
  }
  // Avoid importing formatClock into this low-level chart helper.
  if (sec < kickoff) return `KO−${formatMs(kickoff - sec)}`
  if (sec <= halfTime) {
    const elapsed = sec - kickoff
    return elapsed > 2700
      ? `45+${formatMs(elapsed - 2700)}`
      : formatMs(elapsed)
  }
  if (sec < secondHalf) return `HT ${formatMs(sec - halfTime)}`
  if (sec <= fullTime) {
    const elapsed = sec - secondHalf
    return elapsed > 2700
      ? `90+${formatMs(elapsed - 2700)}`
      : formatMs(2700 + elapsed)
  }
  return `FT+${formatMs(sec - fullTime)}`
}

export function getCompareTimeTicks(
  phases: ReturnType<typeof import('../shared/compare').getPhaseTimes>,
  windowStart: number,
  windowEnd: number,
  plotLeft: number,
  plotWidth: number,
): number[] {
  const start = Math.round(windowStart)
  const end = Math.round(windowEnd)
  if (!phases || end <= start) return []
  const span = end - start
  const count = Math.max(2, plotWidth / COMPARE_CHART.tickPixels)
  const step =
    COMPARE_CHART.axisSteps.find((value) => value >= span / count) ??
    COMPARE_CHART.axisSteps[COMPARE_CHART.axisSteps.length - 1]
  const ticks: number[] = []
  const add = (a: number, b: number, origin: number) => {
    if (step <= 0) return
    for (
      let s = origin + Math.ceil((a - origin) / step) * step;
      s < b;
      s += step
    ) {
      ticks.push(s)
    }
  }
  const { kickoff, halfTime, secondHalf, fullTime, lastSecond } = phases
  add(0, kickoff, kickoff)
  add(kickoff, halfTime, kickoff)
  ticks.push(Math.round((halfTime + secondHalf) / 2))
  add(secondHalf, fullTime, secondHalf - 2700)
  add(fullTime, lastSecond + 1, fullTime)
  const x = (s: number) => plotLeft + ((s - start) / span) * plotWidth
  // Kick-off (`0:00`) and half-time (`HT`) win collisions over neighbouring
  // ticks such as `KO−30:00`, even when they come later in time.
  const priority = (s: number): number => {
    const label = compareAxisTickLabel(s, phases)
    if (label === '0:00') return 0
    if (label === 'HT') return 1
    return 2
  }
  const byPriority = ticks
    .filter((s) => s >= start && s <= end)
    .sort((a, b) => priority(a) - priority(b) || a - b)
  const spacedByPriority: number[] = []
  for (const s of byPriority) {
    if (
      spacedByPriority.every(
        (kept) => Math.abs(x(s) - x(kept)) > COMPARE_CHART.tickMinGap,
      )
    ) {
      spacedByPriority.push(s)
    }
  }
  const spaced = [...spacedByPriority].sort((a, b) => a - b)
  // Drop labels whose rendered text would collide. Renderers anchor the
  // first tick `start`, the last `end` and the rest `middle`.
  const interval = (s: number): { left: number; right: number } => {
    const width = compareAxisTickLabel(s, phases).length * COMPARE_CHART.tickLabelCharPx
    const cx = x(s)
    if (s === spaced[0]) return { left: cx, right: cx + width }
    if (s === spaced[spaced.length - 1]) return { left: cx - width, right: cx }
    return { left: cx - width / 2, right: cx + width / 2 }
  }
  const kept: Array<{ left: number; right: number }> = []
  const keptTicks: number[] = []
  for (const s of byPriority) {
    if (!spaced.includes(s)) continue
    const { left, right } = interval(s)
    const collides = kept.some(
      (other) =>
        left < other.right + COMPARE_CHART.tickLabelGapPx &&
        right > other.left - COMPARE_CHART.tickLabelGapPx,
    )
    if (collides) continue
    kept.push({ left, right })
    keptTicks.push(s)
  }
  return keptTicks.sort((a, b) => a - b)
}

export function formatCompareValue(
  value: number,
  format: CompareChartValueFormat,
): string {
  if (format === 'usd') {
    return `$${value.toLocaleString('en-US', { maximumFractionDigits: 0 })}`
  }
  const core = value.toFixed(2)
  return Number(core) === 0 ? '0¢' : `${core}¢`
}

export function formatCompareTick(
  value: number,
  format: CompareChartValueFormat,
): string {
  if (format === 'cents') return `${value}¢`
  const abs = Math.abs(value)
  if (abs >= 1_000_000) return `$${Number((value / 1_000_000).toPrecision(3))}M`
  if (abs >= 1_000) return `$${Number((value / 1_000).toPrecision(3))}k`
  return `$${Number(value.toPrecision(3))}`
}
