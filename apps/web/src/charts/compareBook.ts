import {
  COMPARE_BOOKS,
  type CompareDepthRange,
  type CompareDepthUnit,
} from '../shared/constants'
import type { BookRow } from '../shared/types'

const MICROS_PER_CENT = 10_000
const MICROS_PER_SHARE = 1_000_000

export type CompareBookSide = 'bid' | 'ask'

export interface CompareBookLevel {
  /** Price in cents (0–100). */
  price: number
  /** Level size in shares. */
  shares: number
  /** Cumulative shares from the touch outward. */
  cumulative: number
  /** Level notional in USD (price $ × shares). */
  usd: number
  /** Cumulative USD notional from the touch outward. */
  cumulativeUsd: number
}

export function cumulativeForUnit(level: CompareBookLevel, unit: CompareDepthUnit): number {
  return unit === 'usd' ? level.cumulativeUsd : level.cumulative
}

export function bookLevels(row: BookRow | null, side: CompareBookSide): CompareBookLevel[] {
  if (!row) return []
  const prices = side === 'bid' ? row.bid_px_micros : row.ask_px_micros
  const sizes = side === 'bid' ? row.bid_sz_micros : row.ask_sz_micros
  if (!prices || !sizes) return []

  const count = Math.min(prices.length, sizes.length)
  const levels: CompareBookLevel[] = []
  let cumulative = 0
  let cumulativeUsd = 0
  for (let i = 0; i < count; i += 1) {
    const priceMicros = Number(prices[i])
    const sizeMicros = Number(sizes[i])
    if (!Number.isFinite(priceMicros) || !Number.isFinite(sizeMicros)) continue
    if (priceMicros <= 0 || sizeMicros <= 0) continue
    const shares = sizeMicros / MICROS_PER_SHARE
    const price = priceMicros / MICROS_PER_CENT
    const usd = (price / 100) * shares
    cumulative += shares
    cumulativeUsd += usd
    levels.push({
      price,
      shares,
      cumulative,
      usd,
      cumulativeUsd,
    })
  }
  return levels
}

/** Shared x domain around the mean of both venue mids, or a fixed range. */
export function compareDepthDomain(
  range: CompareDepthRange,
  mids: (number | null | undefined)[],
): [number, number] {
  if (range === '0-100') return [0, 100]
  if (range === '5-95') return [5, 95]
  if (range === '10-90') return [10, 90]

  const valid = mids.filter((mid): mid is number => mid != null && Number.isFinite(mid))
  const center =
    valid.length > 0
      ? valid.reduce((sum, mid) => sum + mid, 0) / valid.length
      : 50
  const half = range === 'mid5' ? 5 : range === 'mid25' ? 25 : 10
  const lo = Math.max(0, center - half)
  const hi = Math.min(100, center + half)
  return hi > lo ? [lo, hi] : [0, 100]
}

export interface CompareLadder {
  asks: CompareBookLevel[]
  bids: CompareBookLevel[]
  /** 0–100 percentage on the bid side from top-9 sums in the selected unit. */
  bidPct: number
  /** Max cumulative (selected unit) among displayed top-9 levels for intensity bars. */
  maxCumulative: number
}

export function buildCompareLadder(
  bids: CompareBookLevel[],
  asks: CompareBookLevel[],
  unit: CompareDepthUnit = 'shares',
): CompareLadder {
  const topAsks = asks.slice(0, COMPARE_BOOKS.ladderRows)
  const topBids = bids.slice(0, COMPARE_BOOKS.ladderRows)
  const sizeOf = (level: CompareBookLevel) => (unit === 'usd' ? level.usd : level.shares)
  const bidSum = topBids.reduce((sum, level) => sum + sizeOf(level), 0)
  const askSum = topAsks.reduce((sum, level) => sum + sizeOf(level), 0)
  const total = bidSum + askSum
  const lastAsk = topAsks[topAsks.length - 1]
  const lastBid = topBids[topBids.length - 1]
  const maxCumulative = Math.max(
    lastAsk ? cumulativeForUnit(lastAsk, unit) : 0,
    lastBid ? cumulativeForUnit(lastBid, unit) : 0,
    1,
  )
  return {
    asks: topAsks.slice().reverse(),
    bids: topBids,
    bidPct: total > 0 ? Math.round((bidSum / total) * 100) : 50,
    maxCumulative,
  }
}

export function formatShares(value: number): string {
  return value.toLocaleString('en-US', { maximumFractionDigits: 0 })
}

export function formatUsd(value: number, compact = false): string {
  const abs = Math.abs(value)
  if (abs === 0) return '$0'
  if (abs >= 1_000_000) return `$${(value / 1_000_000).toFixed(compact ? 1 : 2)}M`
  if (abs >= 1_000) return `$${(value / 1_000).toFixed(compact ? 1 : 2)}k`
  if (abs >= 10) return `$${value.toFixed(compact ? 0 : 1)}`
  return `$${value.toFixed(2)}`
}

export function formatDepthValue(
  value: number,
  unit: CompareDepthUnit,
  compact = false,
): string {
  return unit === 'usd' ? formatUsd(value, compact) : formatShares(value)
}

export function formatCents(value: number): string {
  const core = value.toFixed(2)
  return Number(core) === 0 ? '0¢' : `${core}¢`
}

export function formatPriceTick(value: number): string {
  const core = Number.isInteger(value) ? String(value) : value.toFixed(1)
  return Number(core) === 0 ? '0¢' : `${core}¢`
}

export interface CompareBookVenueData {
  key: 'a' | 'b'
  slug: string
  label: string
  color: string
  mid: number | null
  bid: CompareBookLevel[]
  ask: CompareBookLevel[]
  refBid: CompareBookLevel[]
  refAsk: CompareBookLevel[]
}
