<script setup lang="ts">
import { onMounted, computed } from 'vue'
import { APP_TITLE, LAYOUT, THEME_COLORS } from './shared/constants'
import { useGameStore } from './stores/game'
import GameSelect from './features/game-select/GameSelect.vue'
import MatchMeta from './features/match-meta/MatchMeta.vue'
import Playback from './features/playback/Playback.vue'

const store = useGameStore()
onMounted(() => {
  void store.loadGames()
})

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
    </aside>
    <section class="right-pane">
      <Playback />
      <div class="charts-placeholder">
        <p class="placeholder-note">Charts arrive in T9 onward.</p>
      </div>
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

.right-pane {
  display: flex;
  flex-direction: column;
  gap: var(--pane-gap);
  min-width: 0;
}

.charts-placeholder {
  display: flex;
  flex: 1;
  align-items: center;
  justify-content: center;
  min-height: 320px;
  border: 1px solid var(--color-grid);
  border-radius: var(--radius);
  background: var(--color-panel);
}

.placeholder-note {
  margin: 0;
  color: var(--color-muted);
  font-size: 0.9rem;
}
</style>
