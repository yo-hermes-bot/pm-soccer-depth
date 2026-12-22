<script setup lang="ts">
import { onMounted, watch } from "vue";

import DepthChart from "./features/depth-chart/DepthChart.vue";
import GameSelect from "./features/game-select/GameSelect.vue";
import MatchMeta from "./features/match-meta/MatchMeta.vue";
import MetricsTable from "./features/metrics-table/MetricsTable.vue";
import PlaybackBar from "./features/playback/PlaybackBar.vue";
import EventTimeline from "./features/timeline/EventTimeline.vue";
import WalkCharts from "./features/walk-charts/WalkCharts.vue";
import ResetButton from "./features/reset/ResetButton.vue";
import VenueList from "./features/venues/VenueList.vue";
import WarningsFooter from "./features/warnings/WarningsFooter.vue";
import { THEME } from "./shared/constants";
import { useDataStore } from "./stores/data";
import { useFiltersStore } from "./stores/filters";
import { useGameStore } from "./stores/game";

const store = useGameStore();
const data = useDataStore();
const filters = useFiltersStore();
const theme = THEME;

onMounted(() => {
  void store.init();
});

watch(
  () => store.meta,
  (meta) => {
    if (meta) {
      filters.init(meta);
      void data.load(meta.game, data.outcome);
    }
  },
  { immediate: true },
);
</script>

<template>
  <div
    class="app"
    :style="{
      '--bg': theme.background,
      '--panel': theme.panel,
      '--fg': theme.text,
      '--grid': theme.grid,
    }"
  >
    <aside class="left-pane">
      <GameSelect />
      <MatchMeta />
      <EventTimeline />
      <VenueList />
      <ResetButton />
      <WarningsFooter />
      <p v-if="store.error" class="error">{{ store.error }}</p>
      <p v-else-if="store.loading" class="muted">Loading…</p>
    </aside>
    <section class="right-pane">
      <PlaybackBar />
      <DepthChart />
      <WalkCharts />
      <MetricsTable />
    </section>
  </div>
</template>

<style>
:root {
  color-scheme: dark;
}

html,
body,
#app {
  height: 100%;
}

body {
  margin: 0;
  background: var(--bg);
  color: var(--fg);
  font-family: "Inter", "Segoe UI", system-ui, sans-serif;
}

.app {
  height: 100%;
  display: grid;
  grid-template-columns: minmax(260px, 1fr) 3fr;
  gap: 1px;
  background: var(--grid);
}

.left-pane {
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
  padding: 1.5rem;
  background: var(--panel);
  overflow-y: auto;
}

.right-pane {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  padding: 1.5rem;
  background: var(--bg);
  overflow-y: auto;
}

.muted {
  margin: 0;
  opacity: 0.55;
  font-size: 0.85rem;
}

.error {
  margin: 0;
  color: #ef5350;
  font-size: 0.85rem;
}
</style>
