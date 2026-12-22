import { defineStore } from "pinia";

import { loadOutcome } from "../data/outcome";
import { DEFAULT_OUTCOME } from "../shared/constants";
import type { Outcome, ProcessedRow } from "../shared/types";
import { useGameStore } from "./game";

interface DataState {
  slug: string | null;
  outcome: Outcome;
  byVenue: Record<number, (ProcessedRow | null)[]>;
  loading: boolean;
  error: string | null;
}

const cache = new Map<string, Record<number, (ProcessedRow | null)[]>>();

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
        return;
      }
      this.loading = true;
      this.error = null;
      try {
        const rows = await loadOutcome(slug, target);
        const indexed = indexByVenue(rows, nSeconds);
        cache.set(key, indexed);
        if (this.slug === slug && this.outcome === target) {
          this.byVenue = indexed;
        }
      } catch (error) {
        this.error = String(error);
      } finally {
        this.loading = false;
      }
    },
  },
});
