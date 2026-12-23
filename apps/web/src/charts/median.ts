import { median } from 'd3-array'
import type { BookIndex } from '../data/bookIndex'
import {
  DEPTH_FULL_RANGE,
  DRILL_MEDIAN_BIN_CENTS,
} from '../shared/constants'
import {
  cumulativeValuesAt,
  levelsFromRow,
  type DepthCurvePoint,
  type DepthSide,
} from './depth'

export interface MedianTarget {
  index: number
  slug: string
  color: string
  aggregate: boolean
}

export interface MedianSeries {
  slug: string
  color: string
  aggregate: boolean
  bid: DepthCurvePoint[]
  ask: DepthCurvePoint[]
}

interface MedianTimeRange {
  start: number
  endExclusive: number
}

const BIN_COUNT =
  Math.floor((DEPTH_FULL_RANGE[1] - DEPTH_FULL_RANGE[0]) / DRILL_MEDIAN_BIN_CENTS) + 1
const PRICE_BINS: number[] = Array.from(
  { length: BIN_COUNT },
  (_, i) => DEPTH_FULL_RANGE[0] + i * DRILL_MEDIAN_BIN_CENTS,
)

function sideMedians(samples: number[][]): DepthCurvePoint[] {
  const points: DepthCurvePoint[] = []
  for (let i = 0; i < PRICE_BINS.length; i += 1) {
    const values = samples[i]
    if (values.length === 0) continue
    const value = median(values)
    if (value == null || !Number.isFinite(value)) continue
    points.push({ x: PRICE_BINS[i], y: value })
  }
  return points
}

/**
 * Per-side median cumulative notional at every 1c price bin over the drill baseline
 * window [event - 10 min, event). Computed per visible venue and for the aggregate.
 */
export function computeMedianBaselines(
  bookIndex: BookIndex,
  targets: MedianTarget[],
  range: MedianTimeRange | null,
): MedianSeries[] {
  if (!range || range.endExclusive <= range.start) return []

  return targets.map((target) => {
    const bidSamples: number[][] = PRICE_BINS.map(() => [])
    const askSamples: number[][] = PRICE_BINS.map(() => [])

    for (let t = range.start; t < range.endExclusive; t += 1) {
      const row = bookIndex.rowAt(target.index, t)
      if (!row) continue

      const sides: Array<{ side: DepthSide; samples: number[][] }> = [
        { side: 'bid', samples: bidSamples },
        { side: 'ask', samples: askSamples },
      ]
      for (const { side, samples } of sides) {
        const levels = levelsFromRow(row, side)
        if (levels.length === 0) continue
        const values = cumulativeValuesAt(levels, side, PRICE_BINS)
        for (let i = 0; i < values.length; i += 1) {
          samples[i].push(values[i])
        }
      }
    }

    return {
      slug: target.slug,
      color: target.color,
      aggregate: target.aggregate,
      bid: sideMedians(bidSamples),
      ask: sideMedians(askSamples),
    }
  })
}
