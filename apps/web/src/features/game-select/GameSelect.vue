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
  margin: 0 0 var(--space-sm);
  font-size: var(--font-md);
  font-weight: var(--weight-semibold);
  letter-spacing: var(--tracking-wider);
  text-transform: uppercase;
  color: var(--color-muted);
}

.game-list {
  display: flex;
  flex-direction: column;
  gap: var(--space-sm);
}

.game-button {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--space-3xs);
  width: 100%;
  padding: var(--space-md) var(--space-lg);
  border: var(--border-width) solid var(--color-border);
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
  background: var(--tint-active-venue);
}

.game-teams {
  font-weight: var(--weight-semibold);
}

.game-slug {
  font-size: var(--font-sm);
  color: var(--color-muted);
}

.muted {
  margin: 0;
  color: var(--color-muted);
  font-size: var(--font-base);
}
</style>
