import { defineStore } from "pinia";

import { DEFAULT_SPEED } from "../shared/constants";
import { useGameStore } from "./game";

interface PlaybackState {
  /** Head position in seconds, fractional while playing. */
  t: number;
  playing: boolean;
  speed: number;
}

export const usePlaybackStore = defineStore("playback", {
  state: (): PlaybackState => ({
    t: 0,
    playing: false,
    speed: DEFAULT_SPEED,
  }),
  getters: {
    maxT(): number {
      const meta = useGameStore().meta;
      return meta ? meta.n_seconds - 1 : 0;
    },
    atEnd(state): boolean {
      return state.t >= this.maxT;
    },
  },
  actions: {
    play() {
      if (this.playing) return;
      if (this.atEnd) this.t = 0;
      this.playing = true;
    },
    pause() {
      this.playing = false;
    },
    toggle() {
      if (this.playing) this.pause();
      else this.play();
    },
    seek(t: number) {
      this.t = Math.min(Math.max(t, 0), this.maxT);
    },
    setSpeed(speed: number) {
      this.speed = speed;
    },
    /** Advance by match seconds; stops at the end. */
    advance(delta: number) {
      if (!this.playing) return;
      const next = this.t + delta;
      if (next >= this.maxT) {
        this.t = this.maxT;
        this.playing = false;
      } else {
        this.t = next;
      }
    },
    reset() {
      this.t = 0;
      this.playing = false;
      this.speed = DEFAULT_SPEED;
    },
  },
});
