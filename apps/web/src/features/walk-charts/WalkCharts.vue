<script setup lang="ts">
import { computed } from 'vue'
import {
  buildWalkDatasets,
  type WalkMetricData,
  type WalkVenueRef,
} from '../../charts/walk'
import { getBookIndex } from '../../data/bookIndex'
import { THEME_COLORS, VENUE_COLORS } from '../../shared/constants'
import type { VenueMeta } from '../../shared/types'
import { useGameStore } from '../../stores/game'
import { useFiltersStore } from '../../stores/filters'
import { usePlaybackStore } from '../../stores/playback'
import { getPhaseTimes } from '../playback/clock'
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
  const phases = getPhaseTimes(meta.value)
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
</script>

<template>
  <section class="walk-charts" aria-label="Walk metric charts">
    <p v-if="!gameStore.book" class="chart-empty">
      {{ gameStore.loadingBook ? 'Loading order book…' : 'No order book data' }}
    </p>
    <div v-else class="walk-columns">
      <div class="walk-column">
        <WalkChart
          v-for="dataset in leftColumn"
          :key="dataset.metric.key"
          :data="dataset"
          :current-t="currentT"
          :n-seconds="nSeconds"
          :range-start="playback.rangeStart"
          :range-end="playback.rangeEnd"
          :window-start-ms="windowStartMs"
          :half-time="halfTime"
        />
      </div>
      <div class="walk-column">
        <WalkChart
          v-for="dataset in rightColumn"
          :key="dataset.metric.key"
          :data="dataset"
          :current-t="currentT"
          :n-seconds="nSeconds"
          :range-start="playback.rangeStart"
          :range-end="playback.rangeEnd"
          :window-start-ms="windowStartMs"
          :half-time="halfTime"
        />
      </div>
    </div>
  </section>
</template>

<style scoped>
.walk-charts {
  min-width: 0;
}

.walk-columns {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--space-md);
  align-items: start;
}

.walk-column {
  display: flex;
  flex-direction: column;
  gap: var(--space-md);
  min-width: 0;
}

.chart-empty {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 120px;
  margin: 0;
  border: var(--border-width) solid var(--color-border);
  border-radius: var(--radius);
  background: var(--color-panel);
  color: var(--color-muted);
  font-size: var(--font-base);
}
</style>
