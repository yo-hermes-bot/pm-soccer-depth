<script setup lang="ts">
import { onMounted } from 'vue'
import { APP_TITLE, DEFAULT_OUTCOME } from './shared/constants'
import { useGameStore } from './stores/game'
import { useFiltersStore } from './stores/filters'
import { usePlaybackStore } from './stores/playback'
import GameSelect from './features/game-select/GameSelect.vue'
import MatchMeta from './features/match-meta/MatchMeta.vue'
import Timeline from './features/timeline/Timeline.vue'
import VenueList from './features/venues/VenueList.vue'
import Playback from './features/playback/Playback.vue'
import DepthChart from './features/depth-chart/DepthChart.vue'
import WalkCharts from './features/walk-charts/WalkCharts.vue'
import MetricsTable from './features/metrics-table/MetricsTable.vue'
import Warnings from './features/warnings/Warnings.vue'

const store = useGameStore()
const filters = useFiltersStore()
const playback = usePlaybackStore()
onMounted(() => {
  void store.loadGames()
})

function resetAll(): void {
  filters.exitDrill()
  filters.resetVenues()
  filters.resetDepthControls()
  playback.reset(store.meta?.n_seconds ?? 0)
  if (store.meta && store.outcome !== DEFAULT_OUTCOME) {
    void store.loadOutcome(DEFAULT_OUTCOME)
  }
}
</script>

<template>
  <main class="app-shell">
    <aside class="left-pane">
      <h1 class="app-title">{{ APP_TITLE }}</h1>
      <p v-if="store.error" class="error" role="alert">{{ store.error }}</p>
      <GameSelect />
      <MatchMeta />
      <Warnings />
      <Timeline />
      <VenueList />
      <button type="button" class="reset-button" :disabled="!store.meta" @click="resetAll">
        Reset
      </button>
    </aside>
    <section class="right-pane">
      <Playback />
      <DepthChart />
      <WalkCharts />
      <MetricsTable />
    </section>
  </main>
</template>

<style scoped>
.app-shell {
  display: grid;
  grid-template-columns: var(--left-pane-width) 1fr;
  gap: var(--pane-gap);
  min-height: 100vh;
  padding: var(--pane-padding);
  background: var(--color-bg);
  color: var(--color-text);
}

.left-pane {
  display: flex;
  flex-direction: column;
  gap: var(--space-xl);
}

.app-title {
  margin: 0;
  font-size: var(--font-title);
  font-weight: var(--weight-semibold);
  line-height: var(--leading-snug);
  letter-spacing: var(--tracking-normal);
}

.error {
  margin: 0;
  padding: var(--space-md) var(--space-lg);
  border: var(--border-width) solid var(--color-ask);
  border-radius: var(--radius);
  color: var(--color-ask);
  font-size: var(--font-base);
}

.reset-button {
  align-self: flex-start;
  padding: var(--space-sm) var(--space-lg);
  border: var(--border-width) solid var(--color-border);
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--color-text);
  font: inherit;
  font-size: var(--font-md);
  cursor: pointer;
}

.reset-button:hover:not(:disabled) {
  border-color: var(--color-text);
}

.reset-button:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.right-pane {
  display: flex;
  flex-direction: column;
  gap: var(--pane-gap);
  min-width: 0;
}
</style>
