<script setup lang="ts">
import { computed } from 'vue'
import { formatWalkValue } from '../../charts/walk'
import {
  buildTableRows,
  TABLE_METRIC_COLUMNS,
  tableVenueInput,
  type TableCell,
  type TableMetricColumn,
  type TableRow,
  type TableVenueInput,
} from '../../charts/table'
import { formatClock, getPhaseTimes } from '../../shared/compare'
import { LABELS, TABLE_CHART, THEME_COLORS, VENUE_COLORS } from '../../shared/constants'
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

const phases = computed(() => (meta.value ? getPhaseTimes(meta.value) : null))

const tableTime = computed(() => formatClock(currentT.value, phases.value))

const rows = computed<TableRow[]>(() => {
  const frame = gameStore.book
  if (!frame) return []
  return buildTableRows(frame, nSeconds.value, venueInputs.value, currentT.value)
})

const buyColumns = TABLE_METRIC_COLUMNS.filter((column) => column.group === 'buy')
const sellColumns = TABLE_METRIC_COLUMNS.filter((column) => column.group === 'sell')
const quoteColumns = TABLE_METRIC_COLUMNS.filter((column) => column.group === 'quote')

function cellText(row: TableRow, cell: TableCell, column: TableMetricColumn): string {
  if (!row.hasRow) return TABLE_CHART.missingValue
  if (cell.value === null) {
    return column.group === 'quote' ? TABLE_CHART.missingValue : TABLE_CHART.notFillable
  }
  return formatWalkValue(cell.value, column.unit)
}

function cellClass(row: TableRow, cell: TableCell, column: TableMetricColumn): string {
  if (!row.hasRow) return 'missing'
  if (cell.value === null) return column.group === 'quote' ? 'missing' : 'not-fillable'
  return ''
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
  <section id="table" class="metrics-table" aria-label="Metrics at slider time">
    <header class="table-header">
      <div class="table-title-group">
        <h2 class="table-title">{{ LABELS.tableTitlePrefix }} {{ tableTime }}</h2>
        <span class="table-meta">{{ rows.length }} {{ LABELS.tableVenuesSuffix }}</span>
      </div>
    </header>

    <p v-if="!gameStore.book" class="table-empty">
      {{ gameStore.loadingBook ? LABELS.tableEmptyLoading : LABELS.tableEmptyNone }}
    </p>
    <div v-else class="table-scroll">
      <table class="table">
        <thead>
          <tr>
            <th class="col-venue" rowspan="2" scope="col">{{ LABELS.tableVenueColumn }}</th>
            <th
              v-for="column in quoteColumns"
              :key="column.key"
              rowspan="2"
              scope="col"
              class="col-num"
            >
              {{ column.title }}
            </th>
            <th :colspan="buyColumns.length" scope="colgroup" class="col-group">
              {{ LABELS.tableBuyGroup }}
            </th>
            <th :colspan="sellColumns.length" scope="colgroup" class="col-group">
              {{ LABELS.tableSellGroup }}
            </th>
            <th rowspan="2" scope="col" class="col-num">{{ LABELS.tableAgeColumn }}</th>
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
              :class="cellClass(row, row.cells[column.key], column)"
              class="col-num"
            >
              {{ cellText(row, row.cells[column.key], column) }}
            </td>
            <td
              v-for="column in buyColumns"
              :key="`buy-${column.key}`"
              :class="cellClass(row, row.cells[column.key], column)"
              class="col-num"
            >
              {{ cellText(row, row.cells[column.key], column) }}
            </td>
            <td
              v-for="column in sellColumns"
              :key="`sell-${column.key}`"
              :class="cellClass(row, row.cells[column.key], column)"
              class="col-num"
            >
              {{ cellText(row, row.cells[column.key], column) }}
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
  background: var(--color-panel);
  min-width: 0;
}

.table-header {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--space-sm);
  padding: var(--space-lg) var(--space-xl) var(--space-md);
}

.table-title-group {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: var(--space-md);
}

.table-title {
  margin: 0;
  font-size: var(--font-xl);
  font-weight: var(--weight-semibold);
  line-height: var(--leading-snug);
  color: var(--color-text-strong);
}

.table-meta {
  color: var(--color-muted);
  font-size: var(--font-xs);
  font-variant-numeric: tabular-nums;
}

.table-empty {
  display: flex;
  align-items: center;
  justify-content: center;
  margin: 0;
  padding: var(--space-2xl);
  color: var(--color-muted);
  font-size: var(--font-sm);
}

.table-scroll {
  max-height: var(--table-max-height);
  overflow: auto;
}

.table {
  width: 100%;
  border-collapse: collapse;
  font-family: var(--font-mono);
  font-size: var(--table-font-size);
  font-variant-numeric: tabular-nums;
}

.table th,
.table td {
  padding: var(--table-cell-padding);
  white-space: nowrap;
  text-align: left;
}

.table thead th {
  position: sticky;
  top: 0;
  z-index: 2;
  background: var(--table-header-bg);
  color: var(--color-muted);
  font-family: var(--font-family);
  font-size: var(--table-header-font-size);
  font-weight: var(--weight-semibold);
  letter-spacing: var(--tracking-normal);
  border-bottom: var(--border-width) solid var(--color-border);
}

.table thead tr:first-child th {
  top: 0;
}

.table thead tr:nth-child(2) th {
  top: var(--table-sticky-second-row-top);
}

.table tbody th,
.table tbody td {
  border-bottom: var(--border-width) solid var(--table-line-color);
}

.table tbody tr:last-child th,
.table tbody tr:last-child td {
  border-bottom: none;
}

.table tbody tr:hover th,
.table tbody tr:hover td {
  background: var(--table-row-hover);
}

.table tbody tr.aggregate th,
.table tbody tr.aggregate td {
  background: var(--table-aggregate-bg);
  font-weight: var(--weight-medium);
}

.col-venue {
  position: sticky;
  left: 0;
  z-index: 1;
  min-width: var(--table-sticky-venue-width);
  background: var(--color-panel);
  font-family: var(--font-family);
  font-weight: var(--weight-medium);
  text-align: left;
}

.table thead .col-venue {
  z-index: 3;
  background: var(--table-header-bg);
}

.table tbody tr.aggregate .col-venue {
  background: var(--table-aggregate-bg);
}

.table .col-num {
  text-align: right;
}

.table .col-group {
  text-align: center;
}

.venue-swatch {
  display: inline-block;
  width: v-bind('TABLE_CHART.swatchSize + "px"');
  height: v-bind('TABLE_CHART.swatchSize + "px"');
  margin-right: v-bind('TABLE_CHART.swatchMarginRight');
  border: v-bind('TABLE_CHART.swatchBorderWidth') solid currentColor;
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
  color: v-bind('TABLE_CHART.notFillableColor');
  font-family: var(--font-family);
  font-style: italic;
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
