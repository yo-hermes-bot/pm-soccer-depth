import { PROCESSED_INDEX_URL, processedMetaUrl } from '../shared/constants'
import type { GameMeta, ProcessedIndex } from '../shared/types'

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url)
  if (!response.ok) {
    throw new Error(`Failed to fetch ${url}: ${response.status} ${response.statusText}`)
  }
  return (await response.json()) as T
}

export function loadProcessedIndex(): Promise<ProcessedIndex> {
  return fetchJson<ProcessedIndex>(PROCESSED_INDEX_URL)
}

export function loadGameMeta(slug: string): Promise<GameMeta> {
  return fetchJson<GameMeta>(processedMetaUrl(slug))
}
