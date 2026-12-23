<script setup lang="ts">
import { computed } from 'vue'
import { COMPARE_HEATMAP_LABELS } from '../../shared/constants'
import { buildCompareHeatmap, type CompareHeatmapVenueData } from '../../charts/compareHeatmap'
import { getBookIndex } from '../../data/bookIndex'
import { useCompareStore } from '../../stores/compare'
import HeatmapPanel from './HeatmapPanel.vue'

const store = useCompareStore()

const panels = computed<CompareHeatmapVenueData[]>(() => {
  const frame = store.currentFrame
  if (!frame) return []
  const index = getBookIndex(frame)
  const defs: Array<{ key: 'a' | 'b'; slug: string; venueIndex: number | null }> = [
    { key: 'a', slug: store.venueA, venueIndex: store.venueAIndex },
    { key: 'b', slug: store.venueB, venueIndex: store.venueBIndex },
  ]
  return defs.map((def) => {
    const venue = store.venues.find((item) => item.slug === def.slug)
    return {
      key: def.key,
      slug: def.slug,
      label: venue?.label ?? def.slug,
      grid: buildCompareHeatmap(
        index,
        def.venueIndex,
        store.windowStart,
        store.windowEnd,
        store.heatmapFullRange,
      ),
    }
  })
})
</script>

<template>
  <section class="compare-heatmap" aria-label="Liquidity heatmaps">
    <div v-if="panels.length > 0" class="heatmap-grid">
      <HeatmapPanel v-for="panel in panels" :key="panel.key" :panel="panel" />
    </div>
    <p v-else class="heatmap-empty">{{ COMPARE_HEATMAP_LABELS.empty }}</p>
  </section>
</template>

<style scoped>
.compare-heatmap {
  min-width: 0;
  border-bottom: var(--border-width) solid var(--color-hairline);
  background: var(--color-panel);
}

.heatmap-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--hairline-width);
  background: var(--color-hairline);
}

.heatmap-empty {
  margin: 0;
  padding: var(--space-md) var(--space-lg);
  color: var(--color-muted);
  font-size: var(--font-sm);
}

@media (max-width: 767px) {
  .heatmap-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
