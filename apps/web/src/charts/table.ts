import { getBookIndex } from '../data/bookIndex'
import { TABLE_COLUMN_TITLES } from '../shared/constants'
import type { BookRow, OutcomeFrame, VenueMeta } from '../shared/types'

export type TableMetricKey =
  | 'mid_c'
  | 'spread_10_c'
  | 'liq_5c_usd'
  | 'buy_slip_10_c'
  | 'buy_slip_100_c'
  | 'buy_slip_1000_c'
  | 'sell_slip_10_c'
  | 'sell_slip_100_c'
  | 'sell_slip_1000_c'

export interface TableMetricColumn {
  key: TableMetricKey
  title: string
  unit: 'cents' | 'usd'
  group: 'quote' | 'buy' | 'sell'
}

export const TABLE_METRIC_COLUMNS: readonly TableMetricColumn[] = [
  { key: 'mid_c', title: TABLE_COLUMN_TITLES.mid, unit: 'cents', group: 'quote' },
  { key: 'spread_10_c', title: TABLE_COLUMN_TITLES.spread, unit: 'cents', group: 'quote' },
  { key: 'liq_5c_usd', title: TABLE_COLUMN_TITLES.liq5c, unit: 'usd', group: 'quote' },
  { key: 'buy_slip_10_c', title: TABLE_COLUMN_TITLES.usd10, unit: 'cents', group: 'buy' },
  { key: 'buy_slip_100_c', title: TABLE_COLUMN_TITLES.usd100, unit: 'cents', group: 'buy' },
  { key: 'buy_slip_1000_c', title: TABLE_COLUMN_TITLES.usd1000, unit: 'cents', group: 'buy' },
  { key: 'sell_slip_10_c', title: TABLE_COLUMN_TITLES.usd10, unit: 'cents', group: 'sell' },
  { key: 'sell_slip_100_c', title: TABLE_COLUMN_TITLES.usd100, unit: 'cents', group: 'sell' },
  { key: 'sell_slip_1000_c', title: TABLE_COLUMN_TITLES.usd1000, unit: 'cents', group: 'sell' },
]

export interface TableCell {
  value: number | null
  /** True when the venue has a row at this second but the metric cannot be filled. */
  notFillable: boolean
}

export interface TableRow {
  venueIndex: number
  slug: string
  label: string
  color: string
  aggregate: boolean
  lowData: boolean
  hasRow: boolean
  cells: Record<TableMetricKey, TableCell>
  lastUpdateAgeSec: number | null
}

export interface TableVenueInput {
  index: number
  slug: string
  label: string
  color: string
  aggregate: boolean
  lowData: boolean
}

const ageCache = new WeakMap<OutcomeFrame, Map<number, Int32Array>>()

function sameLevels(
  a: bigint[] | null | undefined,
  b: bigint[] | null | undefined,
): boolean {
  const left = a ?? []
  const right = b ?? []
  if (left.length !== right.length) return false
  for (let i = 0; i < left.length; i += 1) {
    if (left[i] !== right[i]) return false
  }
  return true
}

function sameBookState(a: BookRow, b: BookRow): boolean {
  return (
    a.best_bid_c === b.best_bid_c &&
    a.best_ask_c === b.best_ask_c &&
    sameLevels(a.bid_px_micros, b.bid_px_micros) &&
    sameLevels(a.bid_sz_micros, b.bid_sz_micros) &&
    sameLevels(a.ask_px_micros, b.ask_px_micros) &&
    sameLevels(a.ask_sz_micros, b.ask_sz_micros)
  )
}

/**
 * Seconds since the venue's book last changed at each second `t`.
 * -1 marks seconds before the venue's first snapshot.
 * Cached per frame/venue because the scan is O(n_seconds) per venue.
 */
export function getLastUpdateAges(frame: OutcomeFrame, venueIndex: number): Int32Array {
  let byVenue = ageCache.get(frame)
  if (!byVenue) {
    byVenue = new Map<number, Int32Array>()
    ageCache.set(frame, byVenue)
  }
  const cached = byVenue.get(venueIndex)
  if (cached) return cached

  const index = getBookIndex(frame)
  const rows = index.rowsForVenue(venueIndex)
  const ages = new Int32Array(rows.length)
  let previous: BookRow | null = null
  let age = -1

  for (let t = 0; t < rows.length; t += 1) {
    const row = rows[t]
    if (!row) {
      ages[t] = -1
      previous = null
      age = -1
      continue
    }
    if (previous && sameBookState(previous, row)) {
      age += 1
    } else {
      age = 0
    }
    ages[t] = age
    previous = row
  }

  byVenue.set(venueIndex, ages)
  return ages
}

function metricCell(row: BookRow, key: TableMetricKey): TableCell {
  const value = row[key]
  if (typeof value === 'number' && Number.isFinite(value)) {
    return { value, notFillable: false }
  }
  return { value: null, notFillable: true }
}

export function buildTableRows(
  frame: OutcomeFrame,
  nSeconds: number,
  venues: TableVenueInput[],
  t: number,
): TableRow[] {
  if (nSeconds <= 0) return []
  const index = getBookIndex(frame)
  const safeT = Math.min(Math.max(0, t), nSeconds - 1)

  return venues.map((venue) => {
    const row = index.rowAt(venue.index, safeT)
    const cells = {} as Record<TableMetricKey, TableCell>
    for (const column of TABLE_METRIC_COLUMNS) {
      cells[column.key] = row
        ? metricCell(row, column.key)
        : { value: null, notFillable: false }
    }
    const ages = getLastUpdateAges(frame, venue.index)
    const age = ages.length > safeT ? ages[safeT] : -1
    return {
      venueIndex: venue.index,
      slug: venue.slug,
      label: venue.label,
      color: venue.color,
      aggregate: venue.aggregate,
      lowData: venue.lowData,
      hasRow: row !== null,
      cells,
      lastUpdateAgeSec: age >= 0 ? age : null,
    }
  })
}

export function tableVenueInput(
  venue: VenueMeta,
  color: string,
  aggregate: boolean,
): TableVenueInput {
  return {
    index: venue.index,
    slug: venue.slug,
    label: venue.label,
    color,
    aggregate,
    lowData: venue.low_data,
  }
}
