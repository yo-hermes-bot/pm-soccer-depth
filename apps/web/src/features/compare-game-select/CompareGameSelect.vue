<script setup lang="ts">
import { COMPARE_GAME_SELECT_LABELS } from '../../shared/constants'
import { useCompareStore } from '../../stores/compare'

const store = useCompareStore()
</script>

<template>
  <section class="compare-game-select">
    <h2 class="section-title">{{ COMPARE_GAME_SELECT_LABELS.heading }}</h2>
    <p v-if="store.loadingIndex && store.games.length === 0" class="muted">
      {{ COMPARE_GAME_SELECT_LABELS.loading }}
    </p>
    <p v-else-if="store.games.length === 0" class="muted">
      {{ COMPARE_GAME_SELECT_LABELS.empty }}
    </p>
    <div
      v-else
      class="game-list"
      role="group"
      :aria-label="COMPARE_GAME_SELECT_LABELS.listAria"
    >
      <button
        v-for="game in store.games"
        :key="game.slug"
        type="button"
        class="game-button"
        :class="{ active: game.slug === store.selectedSlug }"
        :title="game.slug"
        :aria-pressed="game.slug === store.selectedSlug"
        :aria-label="`${game.home_team} vs ${game.away_team} (${game.match_id})`"
        :disabled="store.loadingIndex || store.loadingMeta"
        @click="store.selectGame(game.slug)"
      >
        <span class="game-teams">{{ game.home_team }} vs {{ game.away_team }}</span>
        <span class="game-slug">{{ game.match_id }}</span>
      </button>
    </div>
  </section>
</template>

<style scoped>
.section-title {
  margin: 0 0 var(--space-sm);
  font-size: var(--font-md);
  font-weight: var(--weight-semibold);
  letter-spacing: var(--tracking-normal);
  color: var(--color-text);
}

.game-list {
  display: flex;
  flex-direction: column;
  border-top: var(--border-width) solid var(--color-hairline);
}

.game-button {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--space-3xs);
  width: 100%;
  padding: var(--space-sm);
  border: none;
  border-bottom: var(--border-width) solid var(--color-hairline);
  border-left: var(--accent-bar-width) solid transparent;
  border-radius: 0;
  background: transparent;
  color: var(--color-text);
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition:
    background-color var(--motion-fast) ease,
    border-color var(--motion-fast) ease;
}

.game-button:last-child {
  border-bottom: none;
}

.game-button:hover:not(:disabled) {
  background: var(--tint-row-hover);
}

.game-button.active {
  border-left-color: var(--color-accent);
  background: var(--tint-active-row);
}

.game-button:disabled {
  opacity: var(--disabled-opacity);
  cursor: not-allowed;
}

.game-teams {
  font-size: var(--font-base);
  font-weight: var(--weight-medium);
  line-height: var(--leading-snug);
}

.game-slug {
  font-family: var(--font-mono);
  font-size: var(--font-xs);
  color: var(--color-muted);
  font-variant-numeric: tabular-nums;
}

.muted {
  margin: 0;
  color: var(--color-muted);
  font-size: var(--font-sm);
}
</style>
