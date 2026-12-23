<script setup lang="ts">
import { computed } from 'vue'
import { OUTCOME_TOGGLE } from '../../shared/constants'
import type { Outcome } from '../../shared/types'
import { useGameStore } from '../../stores/game'
import { usePlaybackStore } from '../../stores/playback'

const gameStore = useGameStore()
const playback = usePlaybackStore()

const options = computed<Array<{ value: Outcome; label: string }>>(() => {
  const meta = gameStore.meta
  if (!meta) return []
  return [
    { value: 'home', label: meta.home_team },
    { value: 'draw', label: 'Draw' },
    { value: 'away', label: meta.away_team },
  ]
})

async function selectOutcome(next: Outcome): Promise<void> {
  if (!gameStore.meta || next === gameStore.outcome || gameStore.loadingBook) return
  playback.pause()
  await gameStore.loadOutcome(next)
}
</script>

<template>
  <div
    class="outcome-toggle"
    role="group"
    aria-label="Outcome"
    :style="{ '--outcome-active-border': OUTCOME_TOGGLE.activeBorder, '--outcome-active-bg': OUTCOME_TOGGLE.activeBackground }"
  >
    <button
      v-for="option in options"
      :key="option.value"
      type="button"
      class="outcome-button"
      :class="{ active: gameStore.outcome === option.value }"
      :disabled="gameStore.loadingBook || !gameStore.meta"
      :aria-pressed="gameStore.outcome === option.value"
      :title="`Show ${option.label} order book`"
      @click="selectOutcome(option.value)"
    >
      {{ option.label }}
    </button>
    <span v-if="gameStore.loadingBook" class="outcome-loading" role="status">
      {{ OUTCOME_TOGGLE.loadingLabel }}
    </span>
  </div>
</template>

<style scoped>
.outcome-toggle {
  display: inline-flex;
  align-items: center;
  gap: var(--space-xs);
  position: relative;
}

.outcome-button {
  max-width: 9rem;
  padding: var(--space-xs) var(--space-sm);
  border: var(--border-width) solid var(--color-border);
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--color-muted);
  font: inherit;
  font-size: var(--font-sm);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  cursor: pointer;
}

.outcome-button:hover:not(:disabled) {
  border-color: var(--color-text);
  color: var(--color-text);
}

.outcome-button.active {
  border-color: var(--outcome-active-border);
  background: var(--outcome-active-bg);
  color: var(--color-text);
  font-weight: var(--weight-semibold);
}

.outcome-button:disabled {
  opacity: v-bind('OUTCOME_TOGGLE.disabledOpacity');
  cursor: not-allowed;
}

.outcome-loading {
  position: absolute;
  top: 100%;
  right: 0;
  padding-top: var(--space-3xs);
  color: var(--color-muted);
  font-size: var(--font-xs);
  white-space: nowrap;
}
</style>
