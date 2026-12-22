import { DATA_BASE } from "../shared/constants";
import type { GameIndex, GameMeta } from "../shared/types";

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`failed to load ${url}: ${response.status}`);
  }
  return (await response.json()) as T;
}

export function loadGameIndex(): Promise<GameIndex> {
  return fetchJson<GameIndex>(`${DATA_BASE}/index.json`);
}

export function loadGameMeta(slug: string): Promise<GameMeta> {
  return fetchJson<GameMeta>(`${DATA_BASE}/${slug}/meta.json`);
}
