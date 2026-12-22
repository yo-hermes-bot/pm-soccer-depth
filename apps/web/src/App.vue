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
import { CSS_VARS } from "./shared/constants";
import { useDataStore } from "./stores/data";
import { useFiltersStore } from "./stores/filters";
import { useGameStore } from "./stores/game";

const store = useGameStore();
const data = useDataStore();
const filters = useFiltersStore();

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
  <div class="app" :style="CSS_VARS">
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
  font-family: var(--font-sans);
  font-size: 14px;
  -webkit-font-smoothing: antialiased;
}

.app {
  height: 100%;
  display: grid;
  grid-template-columns: minmax(var(--left-pane-min), 1fr) 3fr;
  gap: var(--pane-gap);
  background: var(--grid);
}

.left-pane {
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
  padding: var(--pane-padding);
  background: var(--panel);
  overflow-y: auto;
}

.right-pane {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  padding: var(--pane-padding);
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
  color: var(--danger);
  font-size: 0.85rem;
}
</style>
