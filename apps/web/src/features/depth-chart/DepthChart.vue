<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { scaleLinear, scaleLog, type ScaleLinear, type ScaleLogarithmic } from 'd3-scale'
import { area, curveStepAfter, line } from 'd3-shape'
import {
  buildDepthModel,
  depthCenter,
  depthDomainRange,
  type DepthBandPoint,
  type DepthCurvePoint,
  type DepthVenueInput,
} from '../../charts/depth'
import { computeMedianBaselines, type MedianTarget } from '../../charts/median'
import { getBookIndex } from '../../data/bookIndex'
import {
  DEPTH_CHART,
  DEPTH_CONTROLS,
  DEPTH_DOMAIN_LABELS,
  DEPTH_DOMAINS,
  DEPTH_LOG_MIN_USD,
  LABELS,
  THEME_COLORS,
  VENUE_COLORS,
} from '../../shared/constants'
import type { Outcome, VenueMeta } from '../../shared/types'
import { useGameStore } from '../../stores/game'
import { useFiltersStore } from '../../stores/filters'
import { usePlaybackStore } from '../../stores/playback'

const gameStore = useGameStore()
const playback = usePlaybackStore()
const filters = useFiltersStore()

const containerRef = ref<HTMLElement | null>(null)
const containerWidth = ref(900)
let resizeObserver: ResizeObserver | null = null

onMounted(() => {
  const element = containerRef.value
  if (!element) return
  if (element.clientWidth > 0) containerWidth.value = element.clientWidth
  resizeObserver = new ResizeObserver((entries) => {
    const entry = entries[0]
    if (entry && entry.contentRect.width > 0) {
      containerWidth.value = entry.contentRect.width
    }
  })
  resizeObserver.observe(element)
})

onBeforeUnmount(() => {
  resizeObserver?.disconnect()
})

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

const currentT = computed(() => {
  const nSeconds = meta.value?.n_seconds ?? 0
  if (nSeconds <= 0) return 0
  return Math.min(Math.max(0, playback.sliderValue), nSeconds - 1)
})

const chartRows = computed(() => {
  const index = bookIndex.value
  const aggVenue = aggregateVenue.value
  if (!index || !aggVenue) {
    return { aggregateRow: null, venues: [] as DepthVenueInput[] }
  }
  const t = currentT.value
  const venues: DepthVenueInput[] = visibleVenues.value.map((venue) => ({
    slug: venue.slug,
    label: venue.label,
    color: VENUE_COLORS[venue.slug] ?? THEME_COLORS.muted,
    row: index.rowAt(venue.index, t),
  }))
  return {
    aggregateRow: index.rowAt(aggVenue.index, t),
    venues,
  }
})

const centerPrice = computed(() =>
  depthCenter(
    chartRows.value.aggregateRow,
    chartRows.value.venues.map((venue) => venue.row),
  ),
)

const xRange = computed(() => depthDomainRange(filters.depthDomain, centerPrice.value))

const model = computed(() => {
  if (!bookIndex.value) return null
  const [xMin, xMax] = xRange.value
  return buildDepthModel(chartRows.value.venues, chartRows.value.aggregateRow, xMin, xMax)
})

const margin = DEPTH_CHART.margin
const plotWidth = computed(() => Math.max(10, containerWidth.value - margin.left - margin.right))
const plotHeight = DEPTH_CHART.height - margin.top - margin.bottom

const baselineTargets = computed<MedianTarget[]>(() => {
  const targets: MedianTarget[] = visibleVenues.value.map((venue) => ({
    index: venue.index,
    slug: venue.slug,
    color: VENUE_COLORS[venue.slug] ?? THEME_COLORS.muted,
    aggregate: false,
  }))
  const aggregate = aggregateVenue.value
  if (aggregate) {
    targets.push({
      index: aggregate.index,
      slug: aggregate.slug,
      color: VENUE_COLORS[aggregate.slug] ?? VENUE_COLORS.all ?? THEME_COLORS.text,
      aggregate: true,
    })
  }
  return targets
})

const medianBaselines = computed(() => {
  const index = bookIndex.value
  const range = filters.baselineRange
  if (!index || !range) return []
  return computeMedianBaselines(index, baselineTargets.value, range)
})

const clippedBaselines = computed(() => {
  const [xMin, xMax] = xRange.value
  const within = (points: DepthCurvePoint[]) =>
    points.filter((point) => point.x >= xMin && point.x <= xMax)
  return medianBaselines.value.map((series) => ({
    ...series,
    bid: within(series.bid),
    ask: within(series.ask),
  }))
})

const baselineMaxY = computed(() => {
  let max = 0
  for (const series of clippedBaselines.value) {
    for (const point of series.bid) if (point.y > max) max = point.y
    for (const point of series.ask) if (point.y > max) max = point.y
  }
  return max
})

const xScale = computed(() =>
  scaleLinear().domain(xRange.value).range([0, plotWidth.value]),
)

const yScale = computed<ScaleLinear<number, number> | ScaleLogarithmic<number, number>>(() => {
  if (filters.depthLog) {
    const maxLine = Math.max(model.value?.maxLineY ?? 0, baselineMaxY.value)
    const upper = maxLine > DEPTH_LOG_MIN_USD ? maxLine : DEPTH_LOG_MIN_USD * 100
    return scaleLog()
      .domain([DEPTH_LOG_MIN_USD, upper])
      .range([plotHeight, 0])
      .clamp(true)
  }
  const maxY = Math.max(model.value?.maxY ?? 0, baselineMaxY.value)
  return scaleLinear()
    .domain([0, maxY > 0 ? maxY : 1])
    .nice()
    .range([plotHeight, 0])
})

const xTicks = computed(() => xScale.value.ticks(DEPTH_CHART.xTicks))
const yTicks = computed(() => yScale.value.ticks(DEPTH_CHART.yTicks))

const midGuide = computed(() => {
  const mid = chartRows.value.aggregateRow?.mid_c
  if (mid == null || !Number.isFinite(mid)) return null
  const [xMin, xMax] = xRange.value
  if (mid < xMin || mid > xMax) return null
  const x = xScale.value(mid)
  const clamp = DEPTH_CHART.midGuide.labelClamp
  const labelX = Math.min(Math.max(x, clamp), Math.max(clamp, plotWidth.value - clamp))
  return {
    x,
    labelX,
    label: `${DEPTH_CHART.midGuide.labelPrefix} ${mid.toFixed(1)}¢`,
  }
})

function formatPriceTick(value: number, ticks: number[]): string {
  const step = ticks.length > 1 ? Math.abs(ticks[1] - ticks[0]) : 1
  return `${value.toFixed(step < 1 ? 1 : 0)}¢`
}

function formatUsdTick(value: number): string {
  const abs = Math.abs(value)
  if (abs === 0) return '$0'
  if (abs >= 1_000_000) return `$${(value / 1_000_000).toFixed(1)}M`
  if (abs >= 1_000) return `$${(value / 1_000).toFixed(1)}k`
  if (abs >= 10) return `$${value.toFixed(0)}`
  return `$${value.toFixed(2)}`
}

type DepthScale = ScaleLinear<number, number> | ScaleLogarithmic<number, number>

function areaPath(
  points: DepthBandPoint[],
  xs: ScaleLinear<number, number>,
  ys: DepthScale,
): string {
  return (
    area<DepthBandPoint>()
      .x((point) => xs(point.x))
      .y0((point) => ys(point.y0))
      .y1((point) => ys(point.y1))
      .curve(curveStepAfter)(points) ?? ''
  )
}

function linePath(
  points: DepthCurvePoint[],
  xs: ScaleLinear<number, number>,
  ys: DepthScale,
): string {
  return (
    line<DepthCurvePoint>()
      .x((point) => xs(point.x))
      .y((point) => ys(point.y))
      .curve(curveStepAfter)(points) ?? ''
  )
}

const bidBands = computed(() => {
  const current = model.value
  if (!current) return []
  const xs = xScale.value
  const ys = yScale.value
  return current.bid.bands.flatMap((band) => {
    if (!band.points.some((point) => point.y1 - point.y0 > 0)) return []
    return [{ ...band, path: areaPath(band.points, xs, ys) }]
  })
})

const askBands = computed(() => {
  const current = model.value
  if (!current) return []
  const xs = xScale.value
  const ys = yScale.value
  return current.ask.bands.flatMap((band) => {
    if (!band.points.some((point) => point.y1 - point.y0 > 0)) return []
    return [{ ...band, path: areaPath(band.points, xs, ys) }]
  })
})

const venueLinePaths = computed(() => {
  const current = model.value
  if (!current || !filters.depthLog) return []
  const xs = xScale.value
  const ys = yScale.value
  const paths: Array<{ key: string; d: string; color: string }> = []
  for (const side of ['bid', 'ask'] as const) {
    for (const venueLine of current[side].lines) {
      const d = linePath(venueLine.points, xs, ys)
      if (d) paths.push({ key: `${side}-${venueLine.slug}`, d, color: venueLine.color })
    }
  }
  return paths
})

const aggregatePaths = computed(() => {
  const current = model.value
  if (!current) return []
  const xs = xScale.value
  const ys = yScale.value
  const paths = [
    { key: 'bid', d: linePath(current.bid.aggregate, xs, ys) },
    { key: 'ask', d: linePath(current.ask.aggregate, xs, ys) },
  ]
  return paths.filter((path) => path.d.length > 0)
})

const baselinePaths = computed(() => {
  const xs = xScale.value
  const ys = yScale.value
  const paths: Array<{
    key: string
    d: string
    color: string
    width: number
  }> = []
  for (const series of clippedBaselines.value) {
    const width = series.aggregate
      ? DEPTH_CHART.medianStrokeWidth + 0.2
      : DEPTH_CHART.medianStrokeWidth
    const bid = linePath(series.bid, xs, ys)
    if (bid) paths.push({ key: `median-${series.slug}-bid`, d: bid, color: series.color, width })
    const ask = linePath(series.ask, xs, ys)
    if (ask) paths.push({ key: `median-${series.slug}-ask`, d: ask, color: series.color, width })
  }
  return paths
})

const legendItems = computed(() => {
  const items: Array<{ key: string; label: string; color: string; dashed: boolean }> = [
    ...visibleVenues.value.map((venue) => ({
      key: venue.slug,
      label: venue.label,
      color: VENUE_COLORS[venue.slug] ?? THEME_COLORS.muted,
      dashed: false,
    })),
    {
      key: 'all',
      label: LABELS.depthLegendAggregate,
      color: VENUE_COLORS.all ?? THEME_COLORS.text,
      dashed: true,
    },
  ]
  if (filters.drilledEvent) {
    items.push({
      key: 'median-baseline',
      label: LABELS.depthLegendMedian,
      color: THEME_COLORS.muted,
      dashed: true,
    })
  }
  return items
})

function outcomeLabel(outcome: Outcome): string {
  const currentMeta = meta.value
  if (!currentMeta) return ''
  if (outcome === 'home') return currentMeta.home_team
  if (outcome === 'away') return currentMeta.away_team
  return 'Draw'
}

const outcomeTitle = computed(() => outcomeLabel(gameStore.outcome))

const midLabel = computed(() => {
  const mid = chartRows.value.aggregateRow?.mid_c
  return mid != null && Number.isFinite(mid) ? `${mid.toFixed(1)}¢` : '—'
})
</script>

<template>
  <section class="depth-chart" aria-label="Order book depth chart">
    <header class="chart-header">
      <div class="chart-heading">
        <h2 class="chart-title">{{ LABELS.depthTitlePrefix }} — {{ outcomeTitle }}</h2>
        <div class="chart-mid">
          <span class="chart-mid-label">{{ LABELS.depthMidLabel }}</span>
          <span class="chart-mid-value">{{ midLabel }}</span>
          <span class="chart-meta">{{ LABELS.depthSecondPrefix }} {{ currentT }}</span>
        </div>
        <span v-if="filters.drilledEvent" class="chart-meta">{{ LABELS.depthMedianHint }}</span>
      </div>
      <div class="chart-toolbar">
        <div class="depth-controls">
          <label class="control">
            <input
              v-model="filters.depthLog"
              type="checkbox"
              :aria-label="DEPTH_CONTROLS.logAria"
            />
            <span>{{ DEPTH_CONTROLS.logLabel }}</span>
          </label>
          <label class="control">
            <span>{{ DEPTH_CONTROLS.domainLabel }}</span>
            <select v-model="filters.depthDomain" :aria-label="DEPTH_CONTROLS.domainAria">
              <option v-for="option in DEPTH_DOMAINS" :key="option" :value="option">
                {{ DEPTH_DOMAIN_LABELS[option] }}
              </option>
            </select>
          </label>
        </div>
        <ul class="legend" aria-label="Venue legend">
          <li v-for="item in legendItems" :key="item.key" class="legend-item">
            <span
              class="legend-swatch"
              :class="{ dashed: item.dashed }"
              :style="{ color: item.color }"
            />
            <span>{{ item.label }}</span>
          </li>
        </ul>
      </div>
    </header>

    <div ref="containerRef" class="chart-body">
      <p v-if="!gameStore.book" class="chart-empty">
        {{ gameStore.loadingBook ? LABELS.depthEmptyLoading : LABELS.depthEmptyNone }}
      </p>
      <svg
        v-else
        class="depth-svg"
        :width="containerWidth"
        :height="DEPTH_CHART.height"
        role="img"
        :aria-label="`Depth chart for ${outcomeTitle}`"
      >
        <g :transform="`translate(${margin.left},${margin.top})`">
          <g class="grid">
            <line
              v-for="tick in yTicks"
              :key="`ygrid-${tick}`"
              :x1="0"
              :x2="plotWidth"
              :y1="yScale(tick)"
              :y2="yScale(tick)"
              :stroke="THEME_COLORS.grid"
              :stroke-width="DEPTH_CHART.gridStrokeWidth"
            />
            <line
              v-for="tick in xTicks"
              :key="`xgrid-${tick}`"
              :x1="xScale(tick)"
              :x2="xScale(tick)"
              :y1="0"
              :y2="plotHeight"
              :stroke="THEME_COLORS.grid"
              :stroke-width="DEPTH_CHART.gridStrokeWidth"
            />
          </g>

          <g v-if="!filters.depthLog" class="bands">
            <path
              v-for="band in bidBands"
              :key="`bid-${band.slug}`"
              :d="band.path"
              :fill="band.color"
              :fill-opacity="DEPTH_CHART.bandOpacity"
              :stroke="band.color"
              :stroke-opacity="DEPTH_CHART.bandStrokeOpacity"
              :stroke-width="DEPTH_CHART.bandStrokeWidth"
            />
            <path
              v-for="band in askBands"
              :key="`ask-${band.slug}`"
              :d="band.path"
              :fill="band.color"
              :fill-opacity="DEPTH_CHART.bandOpacity"
              :stroke="band.color"
              :stroke-opacity="DEPTH_CHART.bandStrokeOpacity"
              :stroke-width="DEPTH_CHART.bandStrokeWidth"
            />
          </g>

          <g v-else class="venue-lines">
            <path
              v-for="path in venueLinePaths"
              :key="path.key"
              :d="path.d"
              fill="none"
              :stroke="path.color"
              :stroke-opacity="DEPTH_CHART.bandStrokeOpacity"
              :stroke-width="DEPTH_CHART.venueLineWidth"
            />
          </g>

          <g class="aggregate-outline">
            <path
              v-for="path in aggregatePaths"
              :key="`aggregate-${path.key}`"
              :d="path.d"
              fill="none"
              :stroke="VENUE_COLORS.all ?? THEME_COLORS.text"
              :stroke-width="DEPTH_CHART.aggregateStrokeWidth"
              :stroke-dasharray="DEPTH_CHART.aggregateDash"
            />
          </g>

          <g v-if="baselinePaths.length > 0" class="median-baselines">
            <path
              v-for="path in baselinePaths"
              :key="path.key"
              :d="path.d"
              fill="none"
              :stroke="path.color"
              :stroke-width="path.width"
              :stroke-opacity="DEPTH_CHART.medianOpacity"
              :stroke-dasharray="DEPTH_CHART.medianDash"
              stroke-linejoin="round"
              stroke-linecap="round"
            />
          </g>

          <g v-if="midGuide" class="mid-guide" aria-hidden="true">
            <line
              :x1="midGuide.x"
              :x2="midGuide.x"
              :y1="0"
              :y2="plotHeight"
              :stroke="DEPTH_CHART.midGuide.color"
              :stroke-opacity="DEPTH_CHART.midGuide.opacity"
              :stroke-width="DEPTH_CHART.midGuide.strokeWidth"
              :stroke-dasharray="DEPTH_CHART.midGuide.dash"
            />
            <text
              :x="midGuide.labelX"
              :y="DEPTH_CHART.midGuide.labelOffsetY"
              text-anchor="middle"
              :fill="DEPTH_CHART.midGuide.color"
              :font-size="DEPTH_CHART.midGuide.labelFontSize"
            >
              {{ midGuide.label }}
            </text>
          </g>

          <g class="axes">
            <line
              :x1="0"
              :x2="plotWidth"
              :y1="plotHeight"
              :y2="plotHeight"
              :stroke="THEME_COLORS.muted"
              :stroke-width="DEPTH_CHART.axisStrokeWidth"
            />
            <line
              :x1="0"
              :x2="0"
              :y1="0"
              :y2="plotHeight"
              :stroke="THEME_COLORS.muted"
              :stroke-width="DEPTH_CHART.axisStrokeWidth"
            />

            <g v-for="tick in xTicks" :key="`xtick-${tick}`">
              <line
                :x1="xScale(tick)"
                :x2="xScale(tick)"
                :y1="plotHeight"
                :y2="plotHeight + DEPTH_CHART.tickLength"
                :stroke="THEME_COLORS.muted"
                :stroke-width="DEPTH_CHART.axisStrokeWidth"
              />
              <text
                :x="xScale(tick)"
                :y="plotHeight + DEPTH_CHART.xTickLabelOffset"
                text-anchor="middle"
                :fill="THEME_COLORS.muted"
                :font-size="DEPTH_CHART.tickFontSize"
              >
                {{ formatPriceTick(tick, xTicks) }}
              </text>
            </g>
            <text
              :x="plotWidth / 2"
              :y="plotHeight + DEPTH_CHART.xAxisLabelOffset"
              text-anchor="middle"
              :fill="THEME_COLORS.muted"
              :font-size="DEPTH_CHART.axisLabelFontSize"
            >
              {{ LABELS.depthXAxis }}
            </text>

            <g v-for="tick in yTicks" :key="`ytick-${tick}`">
              <line
                :x1="-DEPTH_CHART.tickLength"
                :x2="0"
                :y1="yScale(tick)"
                :y2="yScale(tick)"
                :stroke="THEME_COLORS.muted"
                :stroke-width="DEPTH_CHART.axisStrokeWidth"
              />
              <text
                :x="DEPTH_CHART.yTickLabelOffset"
                :y="yScale(tick)"
                dy="0.32em"
                text-anchor="end"
                :fill="THEME_COLORS.muted"
                :font-size="DEPTH_CHART.tickFontSize"
              >
                {{ formatUsdTick(tick) }}
              </text>
            </g>
            <text
              :transform="`translate(${-margin.left + DEPTH_CHART.yAxisLabelOffset},${plotHeight / 2}) rotate(-90)`"
              text-anchor="middle"
              :fill="THEME_COLORS.muted"
              :font-size="DEPTH_CHART.axisLabelFontSize"
            >
              {{ LABELS.depthYAxis }}
            </text>
          </g>
        </g>
      </svg>
    </div>
  </section>
</template>

<style scoped>
.depth-chart {
  display: flex;
  flex-direction: column;
  gap: var(--space-md);
  padding: var(--space-lg) var(--space-xl);
  border-bottom: var(--border-width) solid var(--color-hairline);
  background: var(--color-panel);
  min-width: 0;
}

.chart-header {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--space-md) var(--space-2xl);
}

.chart-heading {
  display: flex;
  flex-direction: column;
  gap: var(--space-2xs);
  min-width: 0;
}

.chart-title {
  margin: 0;
  font-size: var(--font-title);
  font-weight: var(--weight-semibold);
  line-height: var(--leading-snug);
  letter-spacing: var(--tracking-tight);
  color: var(--color-text-strong);
}

.chart-mid {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: var(--space-sm);
}

.chart-mid-label {
  font-size: var(--font-xs);
  color: var(--color-muted);
}

.chart-mid-value {
  font-family: var(--font-mono);
  font-size: var(--font-mid);
  font-weight: var(--weight-semibold);
  font-variant-numeric: tabular-nums;
  line-height: var(--leading-tight);
  letter-spacing: var(--tracking-tight);
  color: var(--color-text-strong);
}

.chart-meta {
  font-family: var(--font-mono);
  color: var(--color-muted);
  font-size: var(--font-xs);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.chart-toolbar {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: var(--space-xs);
  min-width: 0;
}

.depth-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-sm) var(--space-md);
  color: var(--color-muted);
  font-size: var(--font-sm);
}

.control {
  display: inline-flex;
  align-items: center;
  gap: var(--space-xs);
  white-space: nowrap;
}

.control input[type='checkbox'] {
  margin: 0;
  accent-color: var(--color-bid);
  cursor: pointer;
}

.control select {
  padding: var(--space-3xs) var(--space-xs);
  border: var(--border-width) solid var(--color-border);
  border-radius: var(--radius-sm);
  background: var(--color-panel-inset);
  color: var(--color-text);
  font-family: var(--font-mono);
  font-size: var(--font-xs);
  cursor: pointer;
}

.legend {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: var(--space-2xs) var(--space-lg);
  margin: 0;
  padding: 0;
  list-style: none;
  color: var(--color-muted);
  font-size: v-bind('DEPTH_CHART.legendFontSize + "px"');
}

.legend-item {
  display: inline-flex;
  align-items: center;
  gap: var(--space-xs);
}

.legend-swatch {
  display: inline-block;
  width: v-bind('DEPTH_CHART.legendSwatchSize + "px"');
  height: v-bind('DEPTH_CHART.legendSwatchSize + "px"');
  border: v-bind('DEPTH_CHART.legendSwatchBorderWidth') solid currentColor;
  border-radius: var(--radius-xs);
  background: currentColor;
}

.legend-swatch.dashed {
  background: transparent;
  border-style: dashed;
}

.chart-body {
  position: relative;
  min-width: 0;
  overflow: hidden;
}

.depth-svg {
  display: block;
  max-width: 100%;
}

.depth-svg text {
  font-family: var(--font-mono);
  font-variant-numeric: tabular-nums;
}

.chart-empty {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: v-bind('DEPTH_CHART.emptyMinHeight');
  margin: 0;
  color: var(--color-muted);
  font-size: var(--font-sm);
}
</style>
