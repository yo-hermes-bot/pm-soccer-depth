<script setup lang="ts">
import { useGameStore } from '../../stores/game'

const store = useGameStore()
</script>

<template>
  <section class="game-select">
    <h2 class="section-title">Games</h2>
    <p v-if="store.loadingIndex" class="muted">Loading games…</p>
    <p v-else-if="store.games.length === 0" class="muted">No processed games found.</p>
    <div v-else class="game-list">
      <button
        v-for="game in store.games"
        :key="game.slug"
        type="button"
        class="game-button"
        :class="{ active: game.slug === store.selectedSlug }"
        @click="store.selectGame(game.slug)"
      >
        <span class="game-teams">{{ game.home_team }} vs {{ game.away_team }}</span>
        <span class="game-slug">{{ game.slug }}</span>
      </button>
    </div>
  </section>
</template>

<style scoped>
.section-title {
  margin: 0 0 0.5rem;
  font-size: 0.75rem;
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--color-muted);
}

.game-list {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.game-button {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.15rem;
  width: 100%;
  padding: 0.6rem 0.7rem;
  border: 1px solid var(--color-grid);
  border-radius: var(--radius);
  background: transparent;
  color: var(--color-text);
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.game-button:hover {
  border-color: var(--color-text);
}

.game-button.active {
  border-color: var(--color-bid);
  background: color-mix(in srgb, var(--color-bid) 14%, transparent);
}

.game-teams {
  font-weight: 600;
}

.game-slug {
  font-size: 0.75rem;
  color: var(--color-muted);
}

.muted {
  margin: 0;
  color: var(--color-muted);
  font-size: 0.85rem;
}
</style>
