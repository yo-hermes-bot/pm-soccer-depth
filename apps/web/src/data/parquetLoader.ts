import { parquetReadObjects, type AsyncBuffer } from 'hyparquet'
import { compressors } from 'hyparquet-compressors'
import { processedOutcomeUrl } from '../shared/constants'
import type { BookRow, Outcome, OutcomeFrame } from '../shared/types'

export interface OutcomeLoader {
  loadOutcome(slug: string, outcome: Outcome): Promise<OutcomeFrame>
}

/**
 * Fetch a parquet file into memory and expose the AsyncBuffer interface hyparquet expects.
 * Files are small (~6 MB total), so a single fetch per snapshot avoids range-request plumbing.
 */
async function fetchAsyncBuffer(url: string): Promise<AsyncBuffer> {
  const response = await fetch(url)
  if (!response.ok) {
    throw new Error(`Failed to fetch ${url}: ${response.status} ${response.statusText}`)
  }
  const buffer = await response.arrayBuffer()
  return {
    byteLength: buffer.byteLength,
    slice: (start: number, end?: number) => buffer.slice(start, end),
  }
}

export class HyparquetOutcomeLoader implements OutcomeLoader {
  private cache = new Map<string, Promise<OutcomeFrame>>()

  loadOutcome(slug: string, outcome: Outcome): Promise<OutcomeFrame> {
    const key = `${slug}/${outcome}`
    const cached = this.cache.get(key)
    if (cached) return cached

    const request = this.readOutcome(slug, outcome).catch((error: unknown) => {
      this.cache.delete(key)
      throw error
    })
    this.cache.set(key, request)
    return request
  }

  private async readOutcome(slug: string, outcome: Outcome): Promise<OutcomeFrame> {
    const file = await fetchAsyncBuffer(processedOutcomeUrl(slug, outcome))
    const rawRows = await parquetReadObjects({ file, compressors })
    const rows = rawRows as unknown as BookRow[]
    return { slug, outcome, rows, rowCount: rows.length }
  }
}

export const outcomeLoader: OutcomeLoader = new HyparquetOutcomeLoader()
