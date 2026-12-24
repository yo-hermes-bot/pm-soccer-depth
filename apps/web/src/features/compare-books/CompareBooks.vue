<script setup lang="ts">
import { computed } from 'vue'
import {
  COMPARE_BOOKS_LABELS,
  COMPARE_DEPTH_RANGE_LABELS,
  COMPARE_DEPTH_RANGES,
  COMPARE_DEPTH_UNITS,
  COMPARE_DEPTH_UNIT_LABELS,
  THEME_COLORS,
  VENUE_COLORS,
  type CompareDepthRange,
  type CompareDepthUnit,
} from '../../shared/constants'
import { clamp } from '../../shared/compare'
import DropdownSelect from '../../shared/DropdownSelect.vue'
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

const rangeOptions: Array<{ value: CompareDepthRange; label: string }> = COMPARE_DEPTH_RANGES.map(
  (value) => ({ value, label: COMPARE_DEPTH_RANGE_LABELS[value] }),
)
const unitOptions: Array<{ value: CompareDepthUnit; label: string }> = COMPARE_DEPTH_UNITS.map(
  (value) => ({ value, label: COMPARE_DEPTH_UNIT_LABELS[value] }),
)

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
      color: VENUE_COLORS[store.venueA] ?? THEME_COLORS.muted,
    },
    {
      key: 'b',
      slug: store.venueB,
      venueIndex: store.venueBIndex,
      color: VENUE_COLORS[store.venueB] ?? THEME_COLORS.muted,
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

function onHeatmapFullChange(event: Event): void {
  store.heatmapFullRange = (event.target as HTMLInputElement).checked
}
</script>

<template>
  <section id="books" class="compare-books" aria-label="Order books">
    <div
      class="book-controls"
      role="group"
      :aria-label="COMPARE_BOOKS_LABELS.controlsAria"
    >
      <label class="checkbox-row book-control">
        <input
          type="checkbox"
          :checked="store.showLadder"
          @change="onLadderChange"
        />
        <span>{{ COMPARE_BOOKS_LABELS.ladderToggle }}</span>
      </label>
      <div class="book-control depth-control">
        <span>{{ COMPARE_BOOKS_LABELS.depthRange }}</span>
        <DropdownSelect
          :modelValue="store.depthRange"
          :options="rangeOptions"
          :ariaLabel="COMPARE_BOOKS_LABELS.depthRangeAria"
          size="sm"
          @update:modelValue="store.depthRange = $event"
        />
      </div>
      <div class="book-control depth-control">
        <span>{{ COMPARE_BOOKS_LABELS.depthUnit }}</span>
        <DropdownSelect
          :modelValue="store.depthUnit"
          :options="unitOptions"
          :ariaLabel="COMPARE_BOOKS_LABELS.depthUnitAria"
          size="sm"
          @update:modelValue="store.depthUnit = $event"
        />
      </div>
      <label class="checkbox-row book-control">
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
      <div class="ab-divider" aria-hidden="true" />
    </div>
  </section>
</template>

<style scoped>
.compare-books {
  min-width: 0;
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

.book-grid {
  position: relative;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--space-2xl);
  background: var(--color-panel);
}

@media (max-width: 767px) {
  .book-controls {
    gap: var(--space-sm);
  }

  .book-control {
    flex: 1 1 100%;
  }

  div.book-control {
    flex-direction: column;
    align-items: flex-start;
    gap: var(--space-2xs);
  }

  .depth-control {
    flex: 1 1 0;
    min-width: 0;
  }

  .depth-control :deep(.dropdown) {
    width: 100%;
  }

  .book-grid {
    grid-template-columns: minmax(0, 1fr);
    gap: 0;
  }
}
</style>
