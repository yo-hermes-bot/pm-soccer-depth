<script setup lang="ts">
import { computed } from 'vue'
import { COMPARE_CHART_LABELS } from '../../shared/constants'
import { getBookIndex } from '../../data/bookIndex'
import {
  computeCompareChartDomain,
  getCompareChartRows,
  getCompareChartTimes,
  sampleCompareChart,
  type CompareChartRow,
  type CompareChartSample,
  type CompareRowAt,
} from '../../charts/compareCharts'
import { useCompareStore } from '../../stores/compare'
import MetricChart from './MetricChart.vue'

const store = useCompareStore()

interface VenueChartData {
  key: 'a' | 'b'
  panelLabel: string
  venueIndex: number | null
  samples: CompareChartSample[]
  refValue: number | null
}

interface ChartGroup {
  rowDef: CompareChartRow
  domain: [number, number]
  venues: VenueChartData[]
}

const groups = computed<{ rowAt: CompareRowAt; groups: ChartGroup[] } | null>(() => {
  const frame = store.currentFrame
  const meta = store.meta
  if (!frame || !meta) return null
  const index = getBookIndex(frame)
  const rowAt: CompareRowAt = (venueIndex, t) => index.rowAt(venueIndex, t)
  const start = store.windowStart
  const end = store.windowEnd
  const times = getCompareChartTimes(start, end)
  const refT = store.refSec == null ? null : Math.round(store.refSec)
  const venues: Array<{
    key: 'a' | 'b'
    panelLabel: string
    venueIndex: number | null
  }> = [
    {
      key: 'a',
      panelLabel:
        store.venues.find((item) => item.slug === store.venueA)?.label ?? store.venueA,
      venueIndex: store.venueAIndex,
    },
    {
      key: 'b',
      panelLabel:
        store.venues.find((item) => item.slug === store.venueB)?.label ?? store.venueB,
      venueIndex: store.venueBIndex,
    },
  ]

  const built = getCompareChartRows().map<ChartGroup>((rowDef) => {
    const domain = computeCompareChartDomain(
      rowDef,
      rowAt,
      venues.map((venue) => venue.venueIndex),
      start,
      end,
    )
    return {
      rowDef,
      domain,
      venues: venues.map((venue) => {
        const refRow =
          rowDef.isLiquidity && refT != null && venue.venueIndex != null
            ? rowAt(venue.venueIndex, refT)
            : null
        const refValue =
          rowDef.isLiquidity && refRow?.mid_c != null && refRow.liq_5c_usd != null
            ? refRow.liq_5c_usd
            : null
        return {
          key: venue.key,
          panelLabel: venue.panelLabel,
          venueIndex: venue.venueIndex,
          samples: sampleCompareChart(rowDef.series, rowAt, venue.venueIndex, times),
          refValue,
        }
      }),
    }
  })

  return { rowAt, groups: built }
})

const goalTimes = computed(() =>
  (store.meta?.events ?? [])
    .filter((event) => event.type === 'GOAL')
    .map((event) => event.t_sec),
)
</script>

<template>
  <section class="compare-charts" :aria-label="COMPARE_CHART_LABELS.sectionAria">
    <template v-if="groups">
      <div
        v-for="group in groups.groups"
        :key="group.rowDef.key"
        class="chart-row"
      >
        <MetricChart
          v-for="venue in group.venues"
          :key="venue.key"
          :row-def="group.rowDef"
          :panel-label="venue.panelLabel"
          :venue-index="venue.venueIndex"
          :row-at="groups.rowAt"
          :samples="venue.samples"
          :domain="group.domain"
          :window-start="store.windowStart"
          :window-end="store.windowEnd"
          :goal-times="goalTimes"
          :ref-value="venue.refValue"
        />
      </div>
    </template>
    <p v-else class="charts-empty">{{ COMPARE_CHART_LABELS.na }}</p>
  </section>
</template>

<style scoped>
.compare-charts {
  display: flex;
  flex-direction: column;
  gap: var(--hairline-width);
  min-width: 0;
  border-bottom: var(--border-width) solid var(--color-hairline);
  background: var(--color-hairline);
}

.chart-row {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--hairline-width);
  background: var(--color-hairline);
}

.charts-empty {
  margin: 0;
  padding: var(--space-md) var(--space-lg);
  background: var(--color-panel);
  color: var(--color-muted);
  font-size: var(--font-sm);
}

@media (max-width: 767px) {
  .chart-row {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
