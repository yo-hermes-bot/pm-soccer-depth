<script setup lang="ts">
import { computed } from 'vue'
import { COMPARE_CHART_LABELS, THEME_COLORS, VENUE_COLORS } from '../../shared/constants'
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
import { useMediaQuery } from '../../shared/useMediaQuery'
import { useCompareStore } from '../../stores/compare'
import MetricChart from './MetricChart.vue'

const store = useCompareStore()
const stacked = useMediaQuery('(max-width: 767px)')

interface VenueChartData {
  key: 'a' | 'b'
  slug: string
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
    slug: string
    panelLabel: string
    venueIndex: number | null
  }> = [
    {
      key: 'a',
      slug: store.venueA,
      panelLabel:
        store.venues.find((item) => item.slug === store.venueA)?.label ?? store.venueA,
      venueIndex: store.venueAIndex,
    },
    {
      key: 'b',
      slug: store.venueB,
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
          slug: venue.slug,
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

const venueHeadings = computed(() => [
  {
    key: 'a' as const,
    letter: 'A',
    slug: store.venueA,
    label: store.venues.find((item) => item.slug === store.venueA)?.label ?? store.venueA,
  },
  {
    key: 'b' as const,
    letter: 'B',
    slug: store.venueB,
    label: store.venues.find((item) => item.slug === store.venueB)?.label ?? store.venueB,
  },
])

const goalTimes = computed(() =>
  (store.meta?.events ?? [])
    .filter((event) => event.type === 'GOAL')
    .map((event) => event.t_sec),
)
</script>

<template>
  <section id="metrics" class="compare-charts" :aria-label="COMPARE_CHART_LABELS.sectionAria">
    <template v-if="groups">
      <div class="venue-heading-row">
        <div v-for="venue in venueHeadings" :key="venue.key" class="venue-heading">
          <h2 class="venue-heading-name">
            <span :style="{ color: VENUE_COLORS[venue.slug] ?? THEME_COLORS.muted }"
              >{{ venue.letter }} {{ venue.label }}</span
            >
          </h2>
        </div>
      </div>
      <div
        v-for="(group, groupIndex) in groups.groups"
        :key="group.rowDef.key"
        class="chart-row"
      >
        <MetricChart
          v-for="venue in group.venues"
          :key="venue.key"
          :row-def="group.rowDef"
          :venue-slug="venue.slug"
          :panel-label="venue.panelLabel"
          :venue-index="venue.venueIndex"
          :row-at="groups.rowAt"
          :samples="venue.samples"
          :domain="group.domain"
          :window-start="store.windowStart"
          :window-end="store.windowEnd"
          :goal-times="goalTimes"
          :ref-value="venue.refValue"
          :show-time-labels="
            groupIndex === groups.groups.length - 1 || (stacked && venue.key === 'b')
          "
        />
      </div>
      <div class="ab-divider" aria-hidden="true" />
    </template>
    <p v-else class="charts-empty">{{ COMPARE_CHART_LABELS.na }}</p>
  </section>
</template>

<style scoped>
.compare-charts {
  position: relative;
  display: flex;
  flex-direction: column;
  min-width: 0;
  background: var(--color-panel);
}

.venue-heading-row {
  position: sticky;
  top: var(--top-bar-height);
  z-index: 5;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--space-2xl);
  background: var(--color-panel);
}

.venue-heading {
  padding: var(--space-sm) var(--space-lg) var(--space-3xs);
}

.venue-heading-name {
  margin: 0;
  font-family: var(--font-family);
  font-size: var(--font-md);
  font-weight: var(--weight-semibold);
  line-height: var(--leading-snug);
}

.chart-row {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--space-2xl);
  background: var(--color-panel);
}

.charts-empty {
  margin: 0;
  padding: var(--space-md) var(--space-lg);
  background: var(--color-panel);
  color: var(--color-muted);
  font-size: var(--font-sm);
}

@media (max-width: 900px) {
  .venue-heading-row {
    top: var(--top-bar-mobile-sticky-height);
  }
}

@media (max-width: 767px) {
  .venue-heading-row {
    display: none;
  }

  .chart-row {
    grid-template-columns: minmax(0, 1fr);
    gap: 0;
  }
}
</style>
