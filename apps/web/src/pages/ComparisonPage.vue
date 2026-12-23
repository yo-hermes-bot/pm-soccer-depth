<script setup lang="ts">
import { onBeforeUnmount, onMounted } from 'vue'
import { useCompareStore } from '../stores/compare'
import CompareTopbar from '../features/compare-topbar/CompareTopbar.vue'
import CompareTimeline from '../features/compare-timeline/CompareTimeline.vue'
import CompareEvents from '../features/compare-events/CompareEvents.vue'
import CompareBooks from '../features/compare-books/CompareBooks.vue'
import CompareHeatmap from '../features/compare-heatmap/CompareHeatmap.vue'

const store = useCompareStore()

onMounted(() => {
  void store.load()
})

onBeforeUnmount(() => {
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
          <section class="compare-card compare-placeholder">
            <p>
              Metric charts arrive in the next slice.
            </p>
          </section>
        </div>
      </div>
    </template>
  </main>
</template>

<style scoped>
.compare-shell {
  min-height: 100vh;
  padding: 16px;
  background: var(--color-bg);
  color: var(--color-text);
}

.compare-card {
  margin-bottom: 12px;
  padding: 12px 16px;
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
}

.compare-error {
  padding: 8px 12px;
  border: var(--border-width) solid var(--color-ask);
  border-radius: var(--radius-sm);
  color: var(--color-ask);
}
</style>
