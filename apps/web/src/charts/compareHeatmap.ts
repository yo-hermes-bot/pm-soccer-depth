import { COMPARE_HEATMAP } from '../shared/constants'
import { clamp } from '../shared/compare'
import type { BookIndex } from '../data/bookIndex'
import type { BookRow } from '../shared/types'
import { bookLevels, type CompareBookSide } from './compareBook'

export interface CompareHeatmapGrid {
  lo: number
  hi: number
  width: number
  height: number
  /** Per-column alpha (0–1) indexed by 1¢ price bin (0–100). */
  columns: Float32Array[]
  /** Mid price per column in cents, or NaN when no row/mid. */
  mids: Float32Array
}

export interface CompareHeatmapVenueData {
  key: 'a' | 'b'
  slug: string
  label: string
  color: string
  grid: CompareHeatmapGrid
}

const SIDES: CompareBookSide[] = ['bid', 'ask']

/** Accumulate notional (price $ × shares) per 1¢ bin across both book sides. */
function rowNotionalBins(row: BookRow): Float32Array {
  const bins = new Float32Array(COMPARE_HEATMAP.binCount)
  for (const side of SIDES) {
    for (const level of bookLevels(row, side)) {
      const bin = clamp(Math.floor(level.price), 0, COMPARE_HEATMAP.binCount - 1)
      const notional = (level.price / 100) * level.shares
      if (notional > 0) bins[bin] += notional
    }
  }
  return bins
}

/** Auto price range from window mids ±8¢ clipped to 0–100, or full 0–100. */
export function compareHeatmapRange(
  index: BookIndex,
  venueIndex: number | null,
  start: number,
  end: number,
  fullRange: boolean,
): [number, number] {
  if (fullRange || venueIndex == null) return [0, 100]
  let lo = 100
  let hi = 0
  let found = false
  for (let t = start; t <= end; t += 1) {
    const mid = index.rowAt(venueIndex, t)?.mid_c
    if (mid == null || !Number.isFinite(mid)) continue
    found = true
    if (mid < lo) lo = mid
    if (mid > hi) hi = mid
  }
  if (!found || hi < lo) return [0, 100]
  lo = Math.max(0, Math.floor(lo) - COMPARE_HEATMAP.autoPadCents)
  hi = Math.min(100, Math.ceil(hi) + COMPARE_HEATMAP.autoPadCents)
  return hi > lo ? [lo, hi] : [0, 100]
}

/**
 * Build per-column log-scaled heatmap alpha for one venue across the visible window.
 * Columns map the window to `width` canvas columns; duplicate seconds share cached bins.
 */
export function buildCompareHeatmap(
  index: BookIndex,
  venueIndex: number | null,
  windowStart: number,
  windowEnd: number,
  fullRange: boolean,
  width: number = COMPARE_HEATMAP.width,
): CompareHeatmapGrid {
  const start = Math.round(windowStart)
  const end = Math.round(windowEnd)
  const [lo, hi] = compareHeatmapRange(index, venueIndex, start, end, fullRange)
  const safeWidth = Math.max(1, Math.round(width))
  const columns = Array.from(
    { length: safeWidth },
    () => new Float32Array(COMPARE_HEATMAP.binCount),
  )
  const mids = new Float32Array(safeWidth)
  mids.fill(NaN)
  const grid: CompareHeatmapGrid = {
    lo,
    hi,
    width: safeWidth,
    height: COMPARE_HEATMAP.height,
    columns,
    mids,
  }
  if (venueIndex == null || end <= start) return grid

  const span = end - start
  const cache = new Map<number, Float32Array>()
  const rawColumns: Array<Float32Array | null> = new Array(safeWidth).fill(null)
  let maxNotional = 0

  for (let px = 0; px < safeWidth; px += 1) {
    const ratio = safeWidth === 1 ? 0 : px / (safeWidth - 1)
    const t = Math.round(start + ratio * span)
    const row = index.rowAt(venueIndex, t)
    if (!row) continue
    if (row.mid_c != null && Number.isFinite(row.mid_c)) mids[px] = row.mid_c

    let raw = cache.get(t)
    if (!raw) {
      raw = rowNotionalBins(row)
      cache.set(t, raw)
      for (let p = 0; p < raw.length; p += 1) {
        if (raw[p] > maxNotional) maxNotional = raw[p]
      }
    }
    rawColumns[px] = raw
  }

  const maxLog = Math.log1p(maxNotional)
  if (maxLog <= 0) return grid

  for (let px = 0; px < safeWidth; px += 1) {
    const raw = rawColumns[px]
    if (!raw) continue
    const column = columns[px]
    for (let p = lo; p <= hi; p += 1) {
      const notional = raw[p]
      if (notional <= 0) continue
      const normalized = Math.log1p(notional) / maxLog
      column[p] = Math.min(1, normalized * normalized * COMPARE_HEATMAP.alphaScale)
    }
  }
  return grid
}

/** Five y-axis labels from hi to lo, matching the reference heatmap. */
export function compareHeatmapLabels(lo: number, hi: number): number[] {
  return [hi, (3 * hi + lo) / 4, (hi + lo) / 2, (hi + 3 * lo) / 4, lo].map((value) =>
    Math.round(value),
  )
}
