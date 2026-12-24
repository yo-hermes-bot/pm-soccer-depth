<script setup lang="ts">
import { computed } from 'vue'
import {
  buildWalkDatasets,
  type WalkMetricData,
  type WalkVenueRef,
} from '../../charts/walk'
import { getBookIndex } from '../../data/bookIndex'
import { LABELS, THEME_COLORS, VENUE_COLORS, WALK_CHART } from '../../shared/constants'
import type { VenueMeta } from '../../shared/types'
import { useGameStore } from '../../stores/game'
import { useFiltersStore } from '../../stores/filters'
import { usePlaybackStore } from '../../stores/playback'
import { getPartialPhaseTimes } from '../../shared/matchTimeline'
import WalkChart from './WalkChart.vue'

const gameStore = useGameStore()
const filters = useFiltersStore()
const playback = usePlaybackStore()

const meta = computed(() => gameStore.meta)
const bookIndex = computed(() => (gameStore.book ? getBookIndex(gameStore.book) : null))

const visibleVenues = computed<VenueMeta[]>(() => filters.visibleVenues)

const aggregateVenue = computed<VenueMeta | null>(() => {
  const currentMeta = meta.value
  if (!currentMeta) return null
  return (
    currentMeta.venues.find((venue) => venue.slug === 'all') ??
    currentMeta.venues[currentMeta.venues.length - 1] ??
    null
  )
})

const nSeconds = computed(() => meta.value?.n_seconds ?? 0)

const currentT = computed(() => {
  const total = nSeconds.value
  if (total <= 0) return 0
  return Math.min(Math.max(0, playback.sliderValue), total - 1)
})

const windowStartMs = computed<number | null>(() => {
  const start = meta.value?.window_start
  if (!start) return null
  const parsed = Date.parse(start)
  return Number.isFinite(parsed) ? parsed : null
})

const venueRefs = computed<WalkVenueRef[]>(() => {
  const refs: WalkVenueRef[] = visibleVenues.value.map((venue) => ({
    index: venue.index,
    slug: venue.slug,
    label: venue.label,
    color: VENUE_COLORS[venue.slug] ?? THEME_COLORS.muted,
    dashed: false,
  }))
  const aggregate = aggregateVenue.value
  if (aggregate) {
    refs.push({
      index: aggregate.index,
      slug: aggregate.slug,
      label: aggregate.label,
      color: VENUE_COLORS[aggregate.slug] ?? VENUE_COLORS.all ?? THEME_COLORS.text,
      dashed: true,
    })
  }
  return refs
})

const datasets = computed<WalkMetricData[]>(() => {
  const index = bookIndex.value
  const total = nSeconds.value
  if (!index || total <= 0) return []
  return buildWalkDatasets(total, venueRefs.value, (venueIndex, t) => index.rowAt(venueIndex, t))
})

const halfTime = computed<{ start: number; end: number } | null>(() => {
  const phases = getPartialPhaseTimes(meta.value)
  if (
    phases.firstHalfEnd === null ||
    phases.secondHalfStart === null ||
    phases.secondHalfStart <= phases.firstHalfEnd
  ) {
    return null
  }
  return { start: phases.firstHalfEnd, end: phases.secondHalfStart }
})

const leftColumn = computed(() =>
  datasets.value.filter((dataset) => dataset.metric.column === 'left'),
)
const rightColumn = computed(() =>
  datasets.value.filter((dataset) => dataset.metric.column === 'right'),
)

// Row-major order keeps buy/sell cells paired across the two-column grid.
const gridDatasets = computed<WalkMetricData[]>(() => {
  const left = leftColumn.value
  const right = rightColumn.value
  const ordered: WalkMetricData[] = []
  const count = Math.max(left.length, right.length)
  for (let i = 0; i < count; i += 1) {
    if (left[i]) ordered.push(left[i])
    if (right[i]) ordered.push(right[i])
  }
  return ordered
})
</script>

<template>
  <section class="walk-charts" aria-label="Walk metric charts">
    <p v-if="!gameStore.book" class="chart-empty">
      {{ gameStore.loadingBook ? LABELS.walkEmptyLoading : LABELS.walkEmptyNone }}
    </p>
    <div v-else class="walk-grid">
      <WalkChart
        v-for="dataset in gridDatasets"
        :key="dataset.metric.key"
        class="walk-cell"
        :class="{ 'walk-cell-wide': dataset.metric.key === 'mid_c' }"
        :data="dataset"
        :current-t="currentT"
        :n-seconds="nSeconds"
        :range-start="playback.rangeStart"
        :range-end="playback.rangeEnd"
        :window-start-ms="windowStartMs"
        :half-time="halfTime"
      />
    </div>
  </section>
</template>

<style scoped>
.walk-charts {
  min-width: 0;
  border-bottom: var(--border-width) solid var(--color-hairline);
  background: var(--color-panel);
}

.walk-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--hairline-width);
  background: var(--color-hairline);
}

.walk-cell {
  min-width: 0;
}

.walk-cell-wide {
  grid-column: 1 / -1;
}

.chart-empty {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: v-bind('WALK_CHART.emptyMinHeight');
  margin: 0;
  color: var(--color-muted);
  font-size: var(--font-sm);
}
</style>
