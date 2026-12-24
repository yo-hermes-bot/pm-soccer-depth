<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted } from 'vue'
import { APP_TAGLINE, APP_TITLE, DEFAULT_OUTCOME, FOOTER_NOTE, LABELS } from './shared/constants'
import { kickoffSec, routeHref } from './shared/urlState'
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

const compareHref = computed(() =>
  routeHref('/compare', {
    game: store.selectedSlug ?? undefined,
    outcome: store.outcome,
    t: Math.round(playback.currentSec),
  }),
)

function resetAll(): void {
  filters.exitDrill()
  filters.resetVenues()
  filters.resetDepthControls()
  playback.reset(store.meta?.n_seconds ?? 0, kickoffSec(store.meta))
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
        <a :href="compareHref" class="compare-link">Compare venues →</a>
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
