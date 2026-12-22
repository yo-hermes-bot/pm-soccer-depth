import { defineStore } from "pinia";

import { loadOutcome } from "../data/outcome";
import { DEFAULT_OUTCOME } from "../shared/constants";
import type { Outcome, ProcessedRow } from "../shared/types";
import { useGameStore } from "./game";

interface DataState {
  slug: string | null;
  outcome: Outcome;
  byVenue: Record<number, (ProcessedRow | null)[]>;
  lastUpdate: Record<number, Int32Array>;
  loading: boolean;
  error: string | null;
}

const cache = new Map<string, Record<number, (ProcessedRow | null)[]>>();
const ageCache = new Map<string, Record<number, Int32Array>>();

function equalLevels(a: number[] | null, b: number[] | null): boolean {
  if (a === b) return true;
  if (!a || !b || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function sameBook(a: ProcessedRow, b: ProcessedRow): boolean {
  return (
    equalLevels(a.bid_px_micros, b.bid_px_micros) &&
    equalLevels(a.bid_sz_micros, b.bid_sz_micros) &&
    equalLevels(a.ask_px_micros, b.ask_px_micros) &&
    equalLevels(a.ask_sz_micros, b.ask_sz_micros)
  );
}

/**
 * For every second, the last second in which the venue's book actually
 * changed. Forward-filled rows repeat the same book, so this is the real
 * "last update" behind the age column.
 */
function indexLastUpdate(
  byVenue: Record<number, (ProcessedRow | null)[]>,
  nSeconds: number,
): Record<number, Int32Array> {
  const out: Record<number, Int32Array> = {};
  for (const [key, column] of Object.entries(byVenue)) {
    const venue = Number(key);
    const ages = new Int32Array(nSeconds);
    let last = -1;
    let previous: ProcessedRow | null = null;
    for (let t = 0; t < nSeconds; t += 1) {
      const row = column[t];
      if (row) {
        if (!previous || !sameBook(previous, row)) last = t;
        previous = row;
      }
      ages[t] = last;
    }
    out[venue] = ages;
  }
  return out;
}

function indexByVenue(
  rows: ProcessedRow[],
  nSeconds: number,
): Record<number, (ProcessedRow | null)[]> {
  const byVenue: Record<number, (ProcessedRow | null)[]> = {};
  for (const row of rows) {
    let column = byVenue[row.venue];
    if (!column) {
      column = new Array<ProcessedRow | null>(nSeconds).fill(null);
      byVenue[row.venue] = column;
    }
    column[row.t] = row;
  }
  return byVenue;
}

export const useDataStore = defineStore("data", {
  state: (): DataState => ({
    slug: null,
    outcome: DEFAULT_OUTCOME,
    byVenue: {},
    lastUpdate: {},
    loading: false,
    error: null,
  }),
  getters: {
    rowAt(state) {
      return (venue: number, t: number): ProcessedRow | null =>
        state.byVenue[venue]?.[Math.floor(t)] ?? null;
    },
  },
  actions: {
    async load(slug: string, outcome?: Outcome) {
      const game = useGameStore();
      const nSeconds = game.meta?.n_seconds ?? 0;
      const target = outcome ?? this.outcome;
      this.slug = slug;
      this.outcome = target;
      const key = `${slug}/${target}`;
      const cached = cache.get(key);
      if (cached) {
        this.byVenue = cached;
        this.lastUpdate = ageCache.get(key) ?? {};
        return;
      }
      this.loading = true;
      this.error = null;
      try {
        const rows = await loadOutcome(slug, target);
        const indexed = indexByVenue(rows, nSeconds);
        const ages = indexLastUpdate(indexed, nSeconds);
        cache.set(key, indexed);
        ageCache.set(key, ages);
        if (this.slug === slug && this.outcome === target) {
          this.byVenue = indexed;
          this.lastUpdate = ages;
        }
      } catch (error) {
        this.error = String(error);
      } finally {
        this.loading = false;
      }
    },
  },
});
