import {
  DEPTH_BOUNDED_RANGE,
  DEPTH_DOMAIN_HALF_WIDTHS,
  DEPTH_FULL_RANGE,
  type DepthDomain,
} from '../shared/constants'
import type { BookRow } from '../shared/types'

export const MICROS_PER_DOLLAR = 1_000_000
export const MICROS_PER_CENT = 10_000

export type DepthSide = 'bid' | 'ask'

export interface PriceLevel {
  /** Price in cents. */
  price: number
  /** Notional value in USD. */
  notional: number
}

export interface DepthVenueInput {
  slug: string
  label: string
  color: string
  row: BookRow | null
}

export interface DepthBandPoint {
  x: number
  y0: number
  y1: number
}

export interface DepthBand {
  slug: string
  label: string
  color: string
  points: DepthBandPoint[]
}

export interface DepthCurvePoint {
  x: number
  y: number
}

export interface DepthVenueLine {
  slug: string
  label: string
  color: string
  points: DepthCurvePoint[]
}

export interface DepthSideModel {
  bands: DepthBand[]
  /** Unstacked per-venue cumulative curves (used in log mode). */
  lines: DepthVenueLine[]
  aggregate: DepthCurvePoint[]
}

export interface DepthModel {
  bid: DepthSideModel
  ask: DepthSideModel
  /** Maximum stacked height across both sides (linear mode). */
  maxY: number
  /** Maximum individual curve value across venues and aggregate (log mode). */
  maxLineY: number
}

/**
 * Convert fixed-point micros levels to cents and USD notional.
 * Returns levels sorted by ascending price, with duplicate prices merged.
 */
export function levelsFromRow(row: BookRow | null, side: DepthSide): PriceLevel[] {
  if (!row) return []
  const prices = side === 'bid' ? row.bid_px_micros : row.ask_px_micros
  const sizes = side === 'bid' ? row.bid_sz_micros : row.ask_sz_micros
  if (!prices || !sizes) return []

  const count = Math.min(prices.length, sizes.length)
  const byPrice = new Map<number, number>()

  for (let i = 0; i < count; i += 1) {
    const priceMicros = Number(prices[i])
    const sizeMicros = Number(sizes[i])
    if (!Number.isFinite(priceMicros) || !Number.isFinite(sizeMicros)) continue
    if (priceMicros <= 0 || sizeMicros <= 0) continue

    const price = priceMicros / MICROS_PER_CENT
    const notional = (priceMicros / MICROS_PER_DOLLAR) * (sizeMicros / MICROS_PER_DOLLAR)
    byPrice.set(price, (byPrice.get(price) ?? 0) + notional)
  }

  return Array.from(byPrice, ([price, notional]) => ({ price, notional })).sort(
    (a, b) => a.price - b.price,
  )
}

/**
 * Cumulative notional at each ascending x breakpoint, matching a step-after curve:
 * - bids: sum of levels with price > x (exhausted as x rises toward mid)
 * - asks: sum of levels with price <= x (accumulated as x rises away from mid)
 */
export function cumulativeValuesAt(
  levels: PriceLevel[],
  side: DepthSide,
  xs: number[],
): number[] {
  const values = new Array<number>(xs.length).fill(0)
  if (levels.length === 0) return values

  let index = 0
  if (side === 'ask') {
    let sum = 0
    for (let i = 0; i < xs.length; i += 1) {
      const x = xs[i]
      while (index < levels.length && levels[index].price <= x) {
        sum += levels[index].notional
        index += 1
      }
      values[i] = sum
    }
  } else {
    let total = 0
    for (const level of levels) total += level.notional
    let sum = total
    for (let i = 0; i < xs.length; i += 1) {
      const x = xs[i]
      while (index < levels.length && levels[index].price <= x) {
        sum -= levels[index].notional
        index += 1
      }
      values[i] = Math.max(0, sum)
    }
  }

  return values
}

function sideBreakpoints(
  series: PriceLevel[][],
  xMin: number,
  xMax: number,
): number[] {
  const points = new Set<number>([xMin, xMax])
  for (const levels of series) {
    for (const level of levels) {
      if (level.price >= xMin && level.price <= xMax) points.add(level.price)
    }
  }
  return Array.from(points).sort((a, b) => a - b)
}

function buildSide(
  venues: DepthVenueInput[],
  aggregateRow: BookRow | null,
  side: DepthSide,
  xMin: number,
  xMax: number,
): { model: DepthSideModel; maxY: number; maxLineY: number } {
  const perVenueLevels = venues.map((venue) => levelsFromRow(venue.row, side))
  const xs = sideBreakpoints(perVenueLevels, xMin, xMax)

  const stackedTop = new Array<number>(xs.length).fill(0)
  const bands: DepthBand[] = []
  const lines: DepthVenueLine[] = []
  let maxY = 0
  let maxLineY = 0

  for (let v = 0; v < venues.length; v += 1) {
    const venue = venues[v]
    const values = cumulativeValuesAt(perVenueLevels[v], side, xs)
    const points: DepthBandPoint[] = new Array(xs.length)
    const linePoints: DepthCurvePoint[] = new Array(xs.length)
    for (let i = 0; i < xs.length; i += 1) {
      const y0 = stackedTop[i]
      const y1 = y0 + values[i]
      stackedTop[i] = y1
      points[i] = { x: xs[i], y0, y1 }
      linePoints[i] = { x: xs[i], y: values[i] }
      if (y1 > maxY) maxY = y1
      if (values[i] > maxLineY) maxLineY = values[i]
    }
    bands.push({
      slug: venue.slug,
      label: venue.label,
      color: venue.color,
      points,
    })
    lines.push({
      slug: venue.slug,
      label: venue.label,
      color: venue.color,
      points: linePoints,
    })
  }

  const aggregateLevels = levelsFromRow(aggregateRow, side)
  let aggregate: DepthCurvePoint[] = []
  if (aggregateLevels.length > 0) {
    const aggregateXs = sideBreakpoints([aggregateLevels], xMin, xMax)
    const aggregateValues = cumulativeValuesAt(aggregateLevels, side, aggregateXs)
    aggregate = aggregateXs.map((x, i) => ({ x, y: aggregateValues[i] }))
    for (const point of aggregate) {
      if (point.y > maxY) maxY = point.y
      if (point.y > maxLineY) maxLineY = point.y
    }
  }

  return { model: { bands, lines, aggregate }, maxY, maxLineY }
}

export function buildDepthModel(
  venues: DepthVenueInput[],
  aggregateRow: BookRow | null,
  xMin: number,
  xMax: number,
): DepthModel {
  const bid = buildSide(venues, aggregateRow, 'bid', xMin, xMax)
  const ask = buildSide(venues, aggregateRow, 'ask', xMin, xMax)
  return {
    bid: bid.model,
    ask: ask.model,
    maxY: Math.max(bid.maxY, ask.maxY, 0),
    maxLineY: Math.max(bid.maxLineY, ask.maxLineY, 0),
  }
}

export function depthDomainRange(domain: DepthDomain, center: number): [number, number] {
  if (domain === 'full') return [...DEPTH_FULL_RANGE]
  if (domain === 'bounded') return [...DEPTH_BOUNDED_RANGE]

  const half = DEPTH_DOMAIN_HALF_WIDTHS[domain] ?? 15
  const lo = Math.max(0, center - half)
  const hi = Math.min(100, center + half)
  if (hi <= lo) return [...DEPTH_FULL_RANGE]
  return [lo, hi]
}

export function depthCenter(aggregateRow: BookRow | null, rows: (BookRow | null)[]): number {
  if (aggregateRow?.mid_c != null && Number.isFinite(aggregateRow.mid_c)) {
    return Math.min(100, Math.max(0, aggregateRow.mid_c))
  }
  const mids = rows
    .map((row) => row?.mid_c)
    .filter((mid): mid is number => mid != null && Number.isFinite(mid))
  if (mids.length > 0) {
    const mean = mids.reduce((sum, mid) => sum + mid, 0) / mids.length
    return Math.min(100, Math.max(0, mean))
  }
  return 50
}
