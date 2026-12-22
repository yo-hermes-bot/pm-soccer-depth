<script setup lang="ts">
import { useGameStore } from "../../stores/game";

const store = useGameStore();

function onChange(event: Event) {
  const value = (event.target as HTMLSelectElement).value;
  if (value) void store.select(value);
}
</script>

<template>
  <label class="game-select">
    <span class="field-label">Match</span>
    <select :value="store.slug ?? ''" @change="onChange">
      <option v-for="game in store.games" :key="game.slug" :value="game.slug">
        {{ game.home_team }} vs {{ game.away_team }}
      </option>
    </select>
  </label>
</template>

<style scoped>
.game-select {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}

.field-label {
  font-size: 0.72rem;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  opacity: 0.6;
}

select {
  appearance: none;
  width: 100%;
  padding: 0.6rem 0.7rem;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-md);
  background: var(--input);
  color: inherit;
  font: inherit;
}
</style>
