<script setup lang="ts">
import { computed } from 'vue'
import {
  COMPARE_BOOKS_LABELS,
  COMPARE_DEPTH_RANGE_LABELS,
  COMPARE_DEPTH_RANGES,
  COMPARE_DEPTH_UNITS,
  COMPARE_DEPTH_UNIT_LABELS,
  COMPARE_VENUE_COLORS,
  type CompareDepthRange,
  type CompareDepthUnit,
} from '../../shared/constants'
import { clamp } from '../../shared/compare'
import {
  bookLevels,
  compareDepthDomain,
  type CompareBookLevel,
  type CompareBookSide,
  type CompareBookVenueData,
} from '../../charts/compareBook'
import { getBookIndex } from '../../data/bookIndex'
import { useCompareStore } from '../../stores/compare'
import OrderBookPanel from './OrderBookPanel.vue'

const store = useCompareStore()

function sideLevels(row: Parameters<typeof bookLevels>[0], side: CompareBookSide): CompareBookLevel[] {
  return bookLevels(row, side)
}

const panels = computed<CompareBookVenueData[]>(() => {
  const frame = store.currentFrame
  if (!frame) return []
  const index = getBookIndex(frame)
  const t = clamp(Math.round(store.currentSec), 0, store.maxSec)
  const refT =
    store.refSec == null ? null : clamp(Math.round(store.refSec), 0, store.maxSec)
  const defs: Array<{ key: 'a' | 'b'; slug: string; venueIndex: number | null; color: string }> = [
    {
      key: 'a',
      slug: store.venueA,
      venueIndex: store.venueAIndex,
      color: COMPARE_VENUE_COLORS.a,
    },
    {
      key: 'b',
      slug: store.venueB,
      venueIndex: store.venueBIndex,
      color: COMPARE_VENUE_COLORS.b,
    },
  ]
  return defs.map((def) => {
    const venue = store.venues.find((item) => item.slug === def.slug)
    const row = def.venueIndex == null ? null : index.rowAt(def.venueIndex, t)
    const refRow =
      def.venueIndex == null || refT == null ? null : index.rowAt(def.venueIndex, refT)
    return {
      key: def.key,
      slug: def.slug,
      label: venue?.label ?? def.slug,
      color: def.color,
      mid: row?.mid_c ?? null,
      bid: sideLevels(row, 'bid'),
      ask: sideLevels(row, 'ask'),
      refBid: refRow ? sideLevels(refRow, 'bid') : [],
      refAsk: refRow ? sideLevels(refRow, 'ask') : [],
    }
  })
})

const domain = computed(() =>
  compareDepthDomain(
    store.depthRange,
    panels.value.map((panel) => panel.mid),
  ),
)

function onLadderChange(event: Event): void {
  store.showLadder = (event.target as HTMLInputElement).checked
}

function onRangeChange(event: Event): void {
  store.depthRange = (event.target as HTMLSelectElement).value as CompareDepthRange
}

function onDepthUnitChange(event: Event): void {
  store.depthUnit = (event.target as HTMLSelectElement).value as CompareDepthUnit
}

function onHeatmapFullChange(event: Event): void {
  store.heatmapFullRange = (event.target as HTMLInputElement).checked
}
</script>

<template>
  <section class="compare-books" aria-label="Order books">
    <div
      class="book-controls"
      role="group"
      :aria-label="COMPARE_BOOKS_LABELS.controlsAria"
    >
      <label class="book-control">
        <input
          type="checkbox"
          :checked="store.showLadder"
          @change="onLadderChange"
        />
        <span>{{ COMPARE_BOOKS_LABELS.ladderToggle }}</span>
      </label>
      <label class="book-control">
        <span>{{ COMPARE_BOOKS_LABELS.depthRange }}</span>
        <select
          :value="store.depthRange"
          :aria-label="COMPARE_BOOKS_LABELS.depthRangeAria"
          @change="onRangeChange"
        >
          <option
            v-for="option in COMPARE_DEPTH_RANGES"
            :key="option"
            :value="option"
          >
            {{ COMPARE_DEPTH_RANGE_LABELS[option] }}
          </option>
        </select>
      </label>
      <label class="book-control">
        <span>{{ COMPARE_BOOKS_LABELS.depthUnit }}</span>
        <select
          :value="store.depthUnit"
          :aria-label="COMPARE_BOOKS_LABELS.depthUnitAria"
          @change="onDepthUnitChange"
        >
          <option
            v-for="option in COMPARE_DEPTH_UNITS"
            :key="option"
            :value="option"
          >
            {{ COMPARE_DEPTH_UNIT_LABELS[option] }}
          </option>
        </select>
      </label>
      <label class="book-control">
        <input
          type="checkbox"
          :checked="store.heatmapFullRange"
          @change="onHeatmapFullChange"
        />
        <span>{{ COMPARE_BOOKS_LABELS.heatmapFull }}</span>
      </label>
    </div>

    <div class="book-grid">
      <OrderBookPanel
        v-for="panel in panels"
        :key="panel.key"
        :panel="panel"
        :domain="domain"
        :show-ladder="store.showLadder"
        :depth-unit="store.depthUnit"
        :has-ref="store.refSec != null"
      />
    </div>
  </section>
</template>

<style scoped>
.compare-books {
  min-width: 0;
  border-bottom: var(--border-width) solid var(--color-hairline);
  background: var(--color-panel);
}

.book-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-sm) var(--space-md);
  padding: var(--space-md) var(--space-lg);
  color: var(--color-muted);
  font-size: var(--font-sm);
}

.book-control {
  display: inline-flex;
  align-items: center;
  gap: var(--space-xs);
  white-space: nowrap;
}

.book-control input[type='checkbox'] {
  margin: 0;
  accent-color: var(--color-bid);
  cursor: pointer;
}

.book-control select {
  padding: var(--space-3xs) var(--space-xs);
  border: var(--border-width) solid var(--color-border);
  border-radius: var(--radius-sm);
  background: var(--color-panel-inset);
  color: var(--color-text);
  font-family: var(--font-mono);
  font-size: var(--font-xs);
  cursor: pointer;
  transition: border-color var(--motion-fast) ease;
}

.book-control select:hover {
  border-color: var(--color-text);
}

.book-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--hairline-width);
  border-top: var(--border-width) solid var(--color-hairline);
  background: var(--color-hairline);
}

@media (max-width: 767px) {
  .book-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
