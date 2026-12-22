<script setup lang="ts">
import { computed } from "vue";

import type { Outcome } from "../../shared/types";
import { useDataStore } from "../../stores/data";
import { useGameStore } from "../../stores/game";
import { usePlaybackStore } from "../../stores/playback";

const game = useGameStore();
const data = useDataStore();
const playback = usePlaybackStore();

const options = computed<{ key: Outcome; label: string; title: string }[]>(
  () => [
    { key: "home", label: "H", title: game.meta?.home_team ?? "Home" },
    { key: "draw", label: "D", title: "Draw" },
    { key: "away", label: "A", title: game.meta?.away_team ?? "Away" },
  ],
);

function select(outcome: Outcome) {
  if (data.outcome === outcome) return;
  playback.pause();
  if (game.slug) void data.load(game.slug, outcome);
}
</script>

<template>
  <div class="outcome-toggle" role="group" aria-label="Outcome">
    <button
      v-for="option in options"
      :key="option.key"
      type="button"
      :class="{ active: data.outcome === option.key }"
      :aria-pressed="data.outcome === option.key"
      :title="option.title"
      @click="select(option.key)"
    >
      {{ option.label }}
    </button>
  </div>
</template>

<style scoped>
.outcome-toggle {
  display: inline-flex;
  padding: 2px;
  border: 1px solid rgba(230, 230, 230, 0.16);
  border-radius: 999px;
}

button {
  width: 1.9rem;
  padding: 0.25rem 0;
  border: none;
  border-radius: 999px;
  background: transparent;
  color: inherit;
  font: inherit;
  font-size: 0.75rem;
  font-weight: 600;
  cursor: pointer;
}

button:hover {
  background: rgba(230, 230, 230, 0.08);
}

button.active {
  background: var(--fg);
  color: var(--bg);
}
</style>
