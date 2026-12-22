<script setup lang="ts">
import { useDataStore } from "../../stores/data";
import { useDrillStore } from "../../stores/drill";
import { useFiltersStore } from "../../stores/filters";
import { useGameStore } from "../../stores/game";
import { usePlaybackStore } from "../../stores/playback";

const game = useGameStore();
const data = useDataStore();
const drill = useDrillStore();
const filters = useFiltersStore();
const playback = usePlaybackStore();

function reset() {
  drill.clear();
  playback.reset();
  filters.reset();
  if (game.slug) void data.load(game.slug, "home");
}
</script>

<template>
  <button type="button" class="reset" :disabled="!game.slug" @click="reset">
    Reset view
  </button>
</template>

<style scoped>
.reset {
  width: 100%;
  padding: 0.45rem 0.6rem;
  border: 1px solid rgba(230, 230, 230, 0.16);
  border-radius: 8px;
  background: transparent;
  color: inherit;
  font: inherit;
  font-size: 0.75rem;
  cursor: pointer;
}

.reset:hover:not(:disabled) {
  background: rgba(230, 230, 230, 0.08);
}

.reset:disabled {
  opacity: 0.4;
  cursor: default;
}
</style>
