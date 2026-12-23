<script setup lang="ts">
import { onBeforeUnmount, onMounted } from 'vue'
import { useCompareStore } from '../stores/compare'
import CompareTopbar from '../features/compare-topbar/CompareTopbar.vue'
import CompareTimeline from '../features/compare-timeline/CompareTimeline.vue'
import CompareEvents from '../features/compare-events/CompareEvents.vue'
import CompareBooks from '../features/compare-books/CompareBooks.vue'
import CompareHeatmap from '../features/compare-heatmap/CompareHeatmap.vue'
import CompareCharts from '../features/compare-charts/CompareCharts.vue'
import { applyCompareTheme, prefersDarkScheme } from '../shared/compareTheme'

const store = useCompareStore()
let colorMedia: MediaQueryList | null = null

function syncTheme(): void {
  applyCompareTheme(prefersDarkScheme() ? 'dark' : 'light')
}

onMounted(() => {
  syncTheme()
  colorMedia = window.matchMedia('(prefers-color-scheme: dark)')
  colorMedia.addEventListener('change', syncTheme)
  void store.load()
})

onBeforeUnmount(() => {
  colorMedia?.removeEventListener('change', syncTheme)
  store.pause()
})
</script>

<template>
  <main class="compare-shell">
    <CompareTopbar />

    <p v-if="store.error" class="compare-error" role="alert">{{ store.error }}</p>

    <section v-if="store.loadingIndex || store.loadingMeta" class="compare-card">
      <p>Loading match metadata…</p>
    </section>

    <template v-else-if="store.meta">
      <CompareTimeline />

      <div class="compare-body">
        <CompareEvents />

        <div class="compare-main">
          <CompareBooks />
          <CompareHeatmap v-if="store.showHeatmap" />
          <CompareCharts />
        </div>
      </div>
    </template>
  </main>
</template>

<style scoped>
.compare-shell {
  min-height: 100vh;
  padding: 12px;
  background: var(--color-bg);
  color: var(--color-text);
  font-family: var(--font-family);
  font-size: 13px;
  font-variant-numeric: tabular-nums;
}

.compare-card {
  margin-bottom: 10px;
  padding: 8px 10px;
  border: var(--border-width) solid var(--color-border);
  border-radius: var(--radius);
  background: var(--color-panel);
}

.compare-card p {
  margin: 0;
  color: var(--color-muted);
  font-size: var(--font-sm);
}

.compare-body {
  display: flex;
  align-items: flex-start;
  gap: 16px;
}

.compare-main {
  flex: 1;
  min-width: 0;
}

@media (max-width: 767px) {
  .compare-body {
    flex-direction: column;
  }

  .compare-shell {
    padding: 8px;
  }
}

.compare-error {
  padding: 8px 12px;
  border: var(--border-width) solid var(--color-ask);
  border-radius: var(--radius-sm);
  color: var(--color-ask);
}
</style>

<style>
.compare-shell h1,
.compare-shell h2 {
  font-family: var(--font-heading);
}

.compare-shell h2 {
  font-size: 14px;
  font-weight: 600;
}

.compare-shell select,
.compare-shell button {
  font-family: var(--font-mono);
}
</style>
