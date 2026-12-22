import { defineStore } from "pinia";

import { DRILL_HALF_WINDOW_MIN } from "../shared/constants";
import type { EventMeta } from "../shared/types";
import { useGameStore } from "./game";
import { usePlaybackStore } from "./playback";

interface DrillState {
  event: EventMeta | null;
}

const HALF_WINDOW_SEC = DRILL_HALF_WINDOW_MIN * 60;

export const useDrillStore = defineStore("drill", {
  state: (): DrillState => ({ event: null }),
  getters: {
    active(state): boolean {
      return state.event !== null;
    },
    start(state): number {
      if (!state.event) return 0;
      return Math.max(0, state.event.t_sec - HALF_WINDOW_SEC);
    },
    end(): number {
      const maxT = (useGameStore().meta?.n_seconds ?? 1) - 1;
      if (!this.event) return maxT;
      return Math.min(maxT, this.event.t_sec + HALF_WINDOW_SEC);
    },
    range(): [number, number] {
      return [this.start, this.end];
    },
  },
  actions: {
    toggle(event: EventMeta) {
      const same =
        this.event !== null &&
        this.event.ts_iso === event.ts_iso &&
        this.event.type === event.type;
      if (same) {
        this.clear();
        return;
      }
      const playback = usePlaybackStore();
      this.event = event;
      playback.pause();
      playback.seek(event.t_sec);
      if (playback.t < this.start) playback.seek(this.start);
      if (playback.t > this.end) playback.seek(this.end);
    },
    clear() {
      this.event = null;
    },
  },
});
