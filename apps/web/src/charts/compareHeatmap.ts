import { COMPARE_HEATMAP } from '../shared/constants'
import type { BookIndex } from '../data/bookIndex'

export interface CompareHeatmapGrid {
  lo: number
  hi: number
  width: number
  height: number
  /** Per-column bid alpha (0–1) indexed by 1¢ price bin (0–100). */
  bidColumns: Float32Array[]
  /** Per-column ask alpha (0–1) indexed by 1¢ price bin (0–100). */
  askColumns: Float32Array[]
  /** Mid price per column in cents, or NaN when no row/mid. */
  mids: Float32Array
  /** Bid level count per column, or -1 when no row/count. */
  bidLevels: Int32Array
  /** Ask level count per column, or -1 when no row/count. */
  askLevels: Int32Array
}

export interface CompareHeatmapVenueData {
  key: 'a' | 'b'
  slug: string
  label: string
  color: string
  grid: CompareHeatmapGrid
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
 * Window max is over sampled columns of (bid[p] + ask[p]), as before the per-side split.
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
  const bidColumns = Array.from(
    { length: safeWidth },
    () => new Float32Array(COMPARE_HEATMAP.binCount),
  )
  const askColumns = Array.from(
    { length: safeWidth },
    () => new Float32Array(COMPARE_HEATMAP.binCount),
  )
  const mids = new Float32Array(safeWidth)
  mids.fill(NaN)
  const bidLevels = new Int32Array(safeWidth)
  bidLevels.fill(-1)
  const askLevels = new Int32Array(safeWidth)
  askLevels.fill(-1)
  const grid: CompareHeatmapGrid = {
    lo,
    hi,
    width: safeWidth,
    height: COMPARE_HEATMAP.height,
    bidColumns,
    askColumns,
    mids,
    bidLevels,
    askLevels,
  }
  if (venueIndex == null || end <= start) return grid

  const span = end - start
  const cache = new Map<
    number,
    { bid: number[] | null; ask: number[] | null }
  >()
  const rawColumns: Array<{ bid: number[] | null; ask: number[] | null } | null> =
    new Array(safeWidth).fill(null)
  let maxNotional = 0

  for (let px = 0; px < safeWidth; px += 1) {
    const ratio = safeWidth === 1 ? 0 : px / (safeWidth - 1)
    const t = Math.round(start + ratio * span)
    const row = index.rowAt(venueIndex, t)
    if (!row) continue
    if (row.mid_c != null && Number.isFinite(row.mid_c)) mids[px] = row.mid_c
    if (row.n_bid_levels != null && Number.isFinite(row.n_bid_levels)) {
      bidLevels[px] = row.n_bid_levels
    }
    if (row.n_ask_levels != null && Number.isFinite(row.n_ask_levels)) {
      askLevels[px] = row.n_ask_levels
    }

    let raw = cache.get(t)
    if (!raw) {
      raw = { bid: row.heat_bins_bid_usd, ask: row.heat_bins_ask_usd }
      cache.set(t, raw)
      for (let p = 0; p < COMPARE_HEATMAP.binCount; p += 1) {
        const combined = (raw.bid?.[p] ?? 0) + (raw.ask?.[p] ?? 0)
        if (combined > maxNotional) maxNotional = combined
      }
    }
    rawColumns[px] = raw
  }

  const maxLog = Math.log1p(maxNotional)
  if (maxLog <= 0) return grid

  const alphaFor = (notional: number): number => {
    if (!(notional > 0)) return 0
    const normalized = Math.log1p(notional) / maxLog
    return Math.min(1, normalized * normalized * COMPARE_HEATMAP.alphaScale)
  }

  for (let px = 0; px < safeWidth; px += 1) {
    const raw = rawColumns[px]
    if (!raw) continue
    const bidColumn = bidColumns[px]
    const askColumn = askColumns[px]
    for (let p = lo; p <= hi; p += 1) {
      bidColumn[p] = alphaFor(raw.bid?.[p] ?? 0)
      askColumn[p] = alphaFor(raw.ask?.[p] ?? 0)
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
