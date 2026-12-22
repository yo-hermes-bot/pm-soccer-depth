import { defineStore } from "pinia";

import { loadGameIndex, loadGameMeta } from "../data/meta";
import type { GameIndexEntry, GameMeta } from "../shared/types";

interface GameState {
  games: GameIndexEntry[];
  slug: string | null;
  meta: GameMeta | null;
  loading: boolean;
  error: string | null;
}

export const useGameStore = defineStore("game", {
  state: (): GameState => ({
    games: [],
    slug: null,
    meta: null,
    loading: false,
    error: null,
  }),
  getters: {
    selected(state): GameIndexEntry | null {
      return state.games.find((game) => game.slug === state.slug) ?? null;
    },
  },
  actions: {
    async init() {
      this.loading = true;
      this.error = null;
      try {
        const index = await loadGameIndex();
        this.games = index.games;
        if (this.games.length > 0 && this.slug === null) {
          await this.select(this.games[0].slug);
        }
      } catch (error) {
        this.error = String(error);
      } finally {
        this.loading = false;
      }
    },
    async select(slug: string) {
      this.slug = slug;
      this.loading = true;
      this.error = null;
      try {
        this.meta = await loadGameMeta(slug);
      } catch (error) {
        this.error = String(error);
      } finally {
        this.loading = false;
      }
    },
  },
});
