<script setup lang="ts">
import { onBeforeUnmount, onMounted } from 'vue'
import { APP_TAGLINE, APP_TITLE, DEFAULT_OUTCOME, FOOTER_NOTE, LABELS } from './shared/constants'
import { subscribeSystemTheme } from './shared/theme'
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
import ComparisonPage from './pages/ComparisonPage.vue'

const isCompareRoute = window.location.pathname.startsWith('/compare')
const store = useGameStore()
const filters = useFiltersStore()
const playback = usePlaybackStore()
let unsubscribeTheme: (() => void) | null = null
onMounted(() => {
  unsubscribeTheme = subscribeSystemTheme()
  if (!isCompareRoute) void store.loadGames()
})
onBeforeUnmount(() => {
  unsubscribeTheme?.()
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
  <ComparisonPage v-if="isCompareRoute" />
  <main v-else class="app-shell">
    <aside class="left-pane">
      <header class="brand">
        <h1 class="app-title">{{ APP_TITLE }}</h1>
        <p class="tagline">{{ APP_TAGLINE }}</p>
        <a href="/compare" class="compare-link">Compare venues →</a>
      </header>
      <p v-if="store.error" class="error" role="alert">{{ store.error }}</p>
      <div class="rail-section">
        <GameSelect />
      </div>
      <div class="rail-section">
        <MatchMeta />
      </div>
      <div class="rail-section">
        <Timeline />
      </div>
      <div class="rail-section">
        <VenueList />
      </div>
      <div class="rail-section rail-actions">
        <button type="button" class="reset-button" :disabled="!store.meta" @click="resetAll">
          {{ LABELS.reset }}
        </button>
      </div>
    </aside>
    <section class="right-pane">
      <Playback />
      <DepthChart />
      <WalkCharts />
      <MetricsTable />
    </section>
    <footer class="notes-band">
      <Warnings />
      <span class="notes-static">{{ FOOTER_NOTE }}</span>
    </footer>
  </main>
</template>

<style scoped>
.app-shell {
  display: grid;
  grid-template-columns: var(--left-pane-width) minmax(0, 1fr);
  grid-template-rows: minmax(0, 1fr) auto;
  min-height: 100vh;
  background: var(--color-bg);
  color: var(--color-text);
}

.left-pane {
  grid-column: 1;
  grid-row: 1;
  position: sticky;
  top: 0;
  align-self: start;
  display: flex;
  flex-direction: column;
  max-height: 100vh;
  overflow-y: auto;
  scrollbar-width: thin;
  scrollbar-color: var(--color-border) transparent;
  border-right: var(--border-width) solid var(--color-border);
  background: var(--color-rail);
}

.brand {
  display: flex;
  flex-direction: column;
  gap: var(--space-2xs);
  padding: var(--rail-padding-y) var(--rail-padding-x);
  border-bottom: var(--border-width) solid var(--color-hairline);
}

.app-title {
  margin: 0;
  font-size: var(--font-brand);
  font-weight: var(--weight-bold);
  font-stretch: var(--font-stretch-condensed);
  line-height: var(--leading-tight);
  letter-spacing: var(--tracking-tight);
  color: var(--color-text-strong);
}

.tagline {
  margin: 0;
  max-width: var(--brand-tagline-max-width);
  font-size: var(--font-sm);
  line-height: var(--leading-snug);
  color: var(--color-muted);
}

.compare-link {
  align-self: flex-start;
  font-family: var(--font-mono);
  font-size: var(--font-xs);
  color: var(--color-accent);
  text-decoration: none;
}

.compare-link:hover {
  text-decoration: underline;
}

.rail-section {
  padding: var(--rail-section-padding-y) var(--rail-padding-x);
}

.rail-section + .rail-section {
  border-top: var(--border-width) solid var(--color-hairline);
}

.rail-actions {
  display: flex;
}

.error {
  margin: var(--rail-section-padding-y) var(--rail-padding-x) 0;
  padding: var(--space-sm) var(--space-md);
  border: var(--border-width) solid var(--color-ask);
  border-radius: var(--radius-sm);
  color: var(--color-ask);
  font-size: var(--font-sm);
}

.reset-button {
  padding: var(--space-xs) var(--space-md);
  border: var(--border-width) solid var(--color-border);
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--color-muted);
  font: inherit;
  font-size: var(--font-sm);
  font-weight: var(--weight-medium);
  letter-spacing: var(--tracking-wide);
  cursor: pointer;
  transition:
    color var(--motion-fast) ease,
    border-color var(--motion-fast) ease;
}

.reset-button:hover:not(:disabled) {
  border-color: var(--color-text);
  color: var(--color-text);
}

.reset-button:disabled {
  opacity: var(--disabled-opacity);
  cursor: not-allowed;
}

.right-pane {
  grid-column: 2;
  grid-row: 1;
  align-self: start;
  display: flex;
  flex-direction: column;
  min-width: 0;
  margin: var(--console-inset);
  overflow: hidden;
  border: var(--border-width) solid var(--color-border);
  border-radius: var(--radius);
  background: var(--color-panel);
}

.notes-band {
  grid-column: 1 / -1;
  grid-row: 2;
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--space-xs) var(--space-lg);
  padding: var(--notes-padding-y) var(--notes-padding-x);
  border-top: var(--border-width) solid var(--color-hairline);
  background: var(--color-rail);
}

.notes-static {
  margin-left: auto;
  font-family: var(--font-mono);
  font-size: var(--font-xs);
  color: var(--color-muted-dim);
  white-space: nowrap;
}

@media (max-width: 900px) {
  .app-shell {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: auto auto auto;
  }

  .left-pane {
    grid-column: 1;
    grid-row: 1;
    position: static;
    max-height: none;
    overflow: visible;
    border-right: none;
    border-bottom: var(--border-width) solid var(--color-border);
  }

  .right-pane {
    grid-column: 1;
    grid-row: 2;
  }

  .notes-band {
    grid-column: 1;
    grid-row: 3;
  }

  .notes-static {
    margin-left: 0;
  }
}
</style>
