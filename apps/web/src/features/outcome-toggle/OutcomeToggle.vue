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
    :style="{
      '--outcome-active-border': OUTCOME_TOGGLE.activeBorder,
      '--outcome-active-bg': OUTCOME_TOGGLE.activeBackground,
      '--outcome-active-text': OUTCOME_TOGGLE.activeTextColor,
      '--outcome-container-border': OUTCOME_TOGGLE.containerBorder,
      '--outcome-container-bg': OUTCOME_TOGGLE.containerBackground,
      '--outcome-divider': OUTCOME_TOGGLE.dividerColor,
    }"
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
  align-items: stretch;
  position: relative;
  border: var(--border-width) solid var(--outcome-container-border);
  border-radius: var(--radius-sm);
  background: var(--outcome-container-bg);
  overflow: visible;
}

.outcome-button {
  max-width: v-bind('OUTCOME_TOGGLE.buttonMaxWidth');
  padding: var(--space-xs) var(--space-sm);
  border: none;
  border-left: var(--border-width) solid var(--outcome-divider);
  border-radius: 0;
  background: transparent;
  color: var(--color-muted);
  font: inherit;
  font-size: var(--font-sm);
  line-height: var(--leading-tight);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  cursor: pointer;
  transition:
    background-color var(--motion-fast) ease,
    color var(--motion-fast) ease;
}

.outcome-button:first-child {
  border-left: none;
  border-top-left-radius: calc(var(--radius-sm) - var(--border-width));
  border-bottom-left-radius: calc(var(--radius-sm) - var(--border-width));
}

.outcome-button:last-of-type {
  border-top-right-radius: calc(var(--radius-sm) - var(--border-width));
  border-bottom-right-radius: calc(var(--radius-sm) - var(--border-width));
}

.outcome-button:hover:not(:disabled) {
  color: var(--color-text);
  background: var(--tint-row-hover);
}

.outcome-button.active {
  background: var(--outcome-active-bg);
  color: var(--outcome-active-text);
  font-weight: var(--weight-semibold);
  box-shadow: inset 0 calc(-1 * var(--border-width) * 2) 0 var(--outcome-active-border);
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
  font-family: var(--font-mono);
  font-size: var(--font-xs);
  white-space: nowrap;
}
</style>
