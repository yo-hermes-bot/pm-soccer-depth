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
    const age = row?.last_update_age_s
    return {
      venueIndex: venue.index,
      slug: venue.slug,
      label: venue.label,
      color: venue.color,
      aggregate: venue.aggregate,
      lowData: venue.lowData,
      hasRow: row !== null,
      cells,
      // Precomputed in prep per grid row; null when the row has no book.
      lastUpdateAgeSec:
        typeof age === 'number' && Number.isFinite(age) ? age : null,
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
