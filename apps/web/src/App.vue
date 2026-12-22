<script setup lang="ts">
import { onMounted } from "vue";

import GameSelect from "./features/game-select/GameSelect.vue";
import MatchMeta from "./features/match-meta/MatchMeta.vue";
import { THEME } from "./shared/constants";
import { useGameStore } from "./stores/game";

const store = useGameStore();
const theme = THEME;

onMounted(() => {
  void store.init();
});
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
      <p v-if="store.error" class="error">{{ store.error }}</p>
      <p v-else-if="store.loading" class="muted">Loading…</p>
    </aside>
    <section class="right-pane">
      <p class="muted">Playback and charts land here.</p>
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
  display: grid;
  place-items: center;
  padding: 1.5rem;
  background: var(--bg);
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
