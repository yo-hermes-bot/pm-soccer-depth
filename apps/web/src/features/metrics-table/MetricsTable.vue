<script setup lang="ts">
import { computed } from 'vue'
import { formatWalkValue } from '../../charts/walk'
import {
  buildTableRows,
  TABLE_METRIC_COLUMNS,
  tableVenueInput,
  type TableCell,
  type TableRow,
  type TableVenueInput,
} from '../../charts/table'
import { TABLE_CHART, THEME_COLORS, VENUE_COLORS } from '../../shared/constants'
import type { VenueMeta } from '../../shared/types'
import { useGameStore } from '../../stores/game'
import { useFiltersStore } from '../../stores/filters'
import { usePlaybackStore } from '../../stores/playback'

const gameStore = useGameStore()
const filters = useFiltersStore()
const playback = usePlaybackStore()

const meta = computed(() => gameStore.meta)
const nSeconds = computed(() => meta.value?.n_seconds ?? 0)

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

const currentT = computed(() => {
  const total = nSeconds.value
  if (total <= 0) return 0
  return Math.min(Math.max(0, playback.sliderValue), total - 1)
})

const venueInputs = computed<TableVenueInput[]>(() => {
  const inputs = visibleVenues.value.map((venue) =>
    tableVenueInput(venue, VENUE_COLORS[venue.slug] ?? THEME_COLORS.muted, false),
  )
  const aggregate = aggregateVenue.value
  if (aggregate) {
    inputs.push(
      tableVenueInput(
        aggregate,
        VENUE_COLORS[aggregate.slug] ?? VENUE_COLORS.all ?? THEME_COLORS.text,
        true,
      ),
    )
  }
  return inputs
})

const rows = computed<TableRow[]>(() => {
  const frame = gameStore.book
  if (!frame) return []
  return buildTableRows(frame, nSeconds.value, venueInputs.value, currentT.value)
})

const buyColumns = TABLE_METRIC_COLUMNS.filter((column) => column.group === 'buy')
const sellColumns = TABLE_METRIC_COLUMNS.filter((column) => column.group === 'sell')
const quoteColumns = TABLE_METRIC_COLUMNS.filter((column) => column.group === 'quote')

function cellText(row: TableRow, cell: TableCell, unit: 'cents' | 'usd'): string {
  if (!row.hasRow) return TABLE_CHART.missingValue
  if (cell.value === null) return TABLE_CHART.notFillable
  return formatWalkValue(cell.value, unit)
}

function cellClass(row: TableRow, cell: TableCell): string {
  if (!row.hasRow) return 'missing'
  return cell.value === null ? 'not-fillable' : ''
}

function ageText(ageSec: number | null): string {
  if (ageSec === null) return TABLE_CHART.missingValue
  return `${ageSec}${TABLE_CHART.ageSuffix}`
}

function ageClass(ageSec: number | null): string {
  if (ageSec === null) return 'missing'
  if (ageSec >= TABLE_CHART.ageStaleThresholdSec) return 'age-stale'
  if (ageSec >= TABLE_CHART.ageFreshThresholdSec) return 'age-warm'
  return ''
}
</script>

<template>
  <section class="metrics-table" aria-label="Metrics at slider time">
    <header class="table-header">
      <div class="table-title-group">
        <h2 class="table-title">Metrics at second {{ currentT }}</h2>
        <span class="table-meta">{{ rows.length }} venues</span>
      </div>
    </header>

    <p v-if="!gameStore.book" class="table-empty">
      {{ gameStore.loadingBook ? 'Loading order book…' : 'No order book data' }}
    </p>
    <div v-else class="table-scroll" :style="{ maxHeight: TABLE_CHART.maxHeight }">
      <table class="table">
        <thead>
          <tr>
            <th class="col-venue" rowspan="2" scope="col">Venue</th>
            <th
              v-for="column in quoteColumns"
              :key="column.key"
              rowspan="2"
              scope="col"
              class="col-num"
            >
              {{ column.title }}
            </th>
            <th :colspan="buyColumns.length" scope="colgroup" class="col-group">Buy</th>
            <th :colspan="sellColumns.length" scope="colgroup" class="col-group">Sell</th>
            <th rowspan="2" scope="col" class="col-num">Age</th>
          </tr>
          <tr>
            <th
              v-for="column in buyColumns"
              :key="`buy-${column.key}`"
              scope="col"
              class="col-num"
            >
              {{ column.title }}
            </th>
            <th
              v-for="column in sellColumns"
              :key="`sell-${column.key}`"
              scope="col"
              class="col-num"
            >
              {{ column.title }}
            </th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="row in rows"
            :key="row.slug"
            :class="{ aggregate: row.aggregate }"
          >
            <th scope="row" class="col-venue">
              <span
                class="venue-swatch"
                :class="{ dashed: row.aggregate }"
                :style="{ color: row.color }"
              />
              <span class="venue-label">{{ row.label }}</span>
            </th>
            <td
              v-for="column in quoteColumns"
              :key="column.key"
              :class="cellClass(row, row.cells[column.key])"
              class="col-num"
            >
              {{ cellText(row, row.cells[column.key], column.unit) }}
            </td>
            <td
              v-for="column in buyColumns"
              :key="`buy-${column.key}`"
              :class="cellClass(row, row.cells[column.key])"
              class="col-num"
            >
              {{ cellText(row, row.cells[column.key], column.unit) }}
            </td>
            <td
              v-for="column in sellColumns"
              :key="`sell-${column.key}`"
              :class="cellClass(row, row.cells[column.key])"
              class="col-num"
            >
              {{ cellText(row, row.cells[column.key], column.unit) }}
            </td>
            <td :class="ageClass(row.lastUpdateAgeSec)" class="col-num col-age">
              {{ ageText(row.lastUpdateAgeSec) }}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
</template>

<style scoped>
.metrics-table {
  display: flex;
  flex-direction: column;
  gap: var(--space-sm);
  padding: var(--space-lg) var(--space-xl);
  border: var(--border-width) solid var(--color-border);
  border-radius: var(--radius);
  background: var(--color-panel);
  min-width: 0;
}

.table-header {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--space-sm);
}

.table-title-group {
  display: flex;
  align-items: baseline;
  gap: var(--space-md);
}

.table-title {
  margin: 0;
  font-size: var(--font-lg);
  font-weight: var(--weight-semibold);
}

.table-meta {
  color: var(--color-muted);
  font-size: var(--font-md);
  font-variant-numeric: tabular-nums;
}

.table-empty {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 80px;
  margin: 0;
  color: var(--color-muted);
  font-size: var(--font-base);
}

.table-scroll {
  overflow: auto;
  border: var(--border-width) solid var(--color-border);
  border-radius: var(--radius-sm);
}

.table {
  width: 100%;
  border-collapse: collapse;
  font-size: v-bind('TABLE_CHART.fontSize');
  font-variant-numeric: tabular-nums;
}

.table th,
.table td {
  padding: v-bind('TABLE_CHART.cellPadding');
  white-space: nowrap;
  text-align: left;
}

.table thead th {
  position: sticky;
  top: 0;
  z-index: 2;
  background: var(--color-bg);
  color: var(--color-muted);
  font-size: v-bind('TABLE_CHART.headerFontSize');
  font-weight: var(--weight-semibold);
  letter-spacing: var(--tracking-normal);
  border-bottom: var(--border-width) solid var(--color-border);
}

.table thead tr:first-child th {
  top: 0;
}

.table thead tr:nth-child(2) th {
  top: 1.65rem;
}

.table tbody th,
.table tbody td {
  border-bottom: var(--border-width) solid var(--color-border);
}

.table tbody tr:last-child th,
.table tbody tr:last-child td {
  border-bottom: none;
}

.col-venue {
  position: sticky;
  left: 0;
  z-index: 1;
  min-width: v-bind('TABLE_CHART.stickyFirstColumnWidth');
  background: var(--color-panel);
}

.table thead .col-venue {
  z-index: 3;
  background: var(--color-bg);
}

.table tbody tr.aggregate .col-venue {
  background: var(--color-panel);
}

.col-num {
  text-align: right;
}

.col-group {
  text-align: center;
  border-left: var(--border-width) solid var(--color-border);
}

.venue-swatch {
  display: inline-block;
  width: v-bind('TABLE_CHART.swatchSize');
  height: v-bind('TABLE_CHART.swatchSize');
  margin-right: var(--space-sm);
  border: 1.5px solid currentColor;
  border-radius: var(--radius-xs);
  background: currentColor;
  vertical-align: middle;
}

.venue-swatch.dashed {
  background: transparent;
  border-style: dashed;
}

.venue-label {
  font-weight: var(--weight-semibold);
  color: var(--color-text);
}

tbody tr.aggregate .venue-label {
  font-style: italic;
}

td.not-fillable {
  color: var(--color-ask);
  font-size: var(--font-xs);
}

td.missing,
th.missing {
  color: var(--color-muted);
}

td.age-warm {
  color: var(--color-muted);
}

td.age-stale {
  color: v-bind('TABLE_CHART.ageStaleColor');
}
</style>
