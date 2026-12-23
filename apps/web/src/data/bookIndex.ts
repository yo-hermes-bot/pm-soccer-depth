import type { BookRow, OutcomeFrame } from '../shared/types'

export interface BookIndex {
  /** Rows for one venue, indexed directly by second `t`. */
  rowsForVenue(venueIndex: number): (BookRow | undefined)[]
  rowAt(venueIndex: number, t: number): BookRow | null
}

function buildIndex(frame: OutcomeFrame): BookIndex {
  const byVenue = new Map<number, (BookRow | undefined)[]>()

  for (const row of frame.rows) {
    let rows = byVenue.get(row.venue)
    if (!rows) {
      rows = []
      byVenue.set(row.venue, rows)
    }
    rows[row.t] = row
  }

  return {
    rowsForVenue(venueIndex) {
      return byVenue.get(venueIndex) ?? []
    },
    rowAt(venueIndex, t) {
      return byVenue.get(venueIndex)?.[t] ?? null
    },
  }
}

const cache = new WeakMap<OutcomeFrame, BookIndex>()

/** Build (once per loaded parquet frame) an O(1) venue/second row lookup. */
export function getBookIndex(frame: OutcomeFrame): BookIndex {
  const cached = cache.get(frame)
  if (cached) return cached
  const index = buildIndex(frame)
  cache.set(frame, index)
  return index
}
