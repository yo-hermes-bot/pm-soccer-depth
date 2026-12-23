<script setup lang="ts">
import { onMounted, computed } from 'vue'
import { APP_TITLE, DEFAULT_OUTCOME, LAYOUT, THEME_COLORS } from './shared/constants'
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

const themeStyle = computed(() => ({
  '--color-bg': THEME_COLORS.background,
  '--color-panel': THEME_COLORS.panel,
  '--color-text': THEME_COLORS.text,
  '--color-muted': THEME_COLORS.muted,
  '--color-grid': THEME_COLORS.grid,
  '--color-bid': THEME_COLORS.bid,
  '--color-ask': THEME_COLORS.ask,
  '--left-pane-width': LAYOUT.leftPaneWidth,
  '--pane-gap': LAYOUT.paneGap,
  '--pane-padding': LAYOUT.panePadding,
  '--radius': LAYOUT.radius,
}))
</script>

<template>
  <main class="app-shell" :style="themeStyle">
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
  gap: 0.9rem;
}

.app-title {
  margin: 0;
  font-size: 1rem;
  font-weight: 600;
  line-height: 1.35;
}

.error {
  margin: 0;
  padding: 0.6rem 0.7rem;
  border: 1px solid var(--color-ask);
  border-radius: var(--radius);
  color: var(--color-ask);
  font-size: 0.85rem;
}

.reset-button {
  align-self: flex-start;
  padding: 0.4rem 0.75rem;
  border: 1px solid var(--color-grid);
  border-radius: 4px;
  background: transparent;
  color: var(--color-text);
  font: inherit;
  font-size: 0.78rem;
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
