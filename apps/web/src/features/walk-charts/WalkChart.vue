<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { scaleLinear } from 'd3-scale'
import {
  buildWalkPath,
  formatWalkTick,
  formatWalkValue,
  type WalkMetricData,
} from '../../charts/walk'
import { HALFTIME_SHADE, LABELS, THEME_COLORS, WALK_CHART } from '../../shared/constants'

const props = defineProps<{
  data: WalkMetricData
  currentT: number
  nSeconds: number
  rangeStart: number
  rangeEnd: number
  windowStartMs: number | null
  halfTime: { start: number; end: number } | null
}>()

const bodyRef = ref<HTMLElement | null>(null)
const bodyWidth = ref(900)
let resizeObserver: ResizeObserver | null = null

onMounted(() => {
  const element = bodyRef.value
  if (!element) return
  if (element.clientWidth > 0) bodyWidth.value = element.clientWidth
  resizeObserver = new ResizeObserver((entries) => {
    const entry = entries[0]
    if (entry && entry.contentRect.width > 0) {
      bodyWidth.value = entry.contentRect.width
    }
  })
  resizeObserver.observe(element)
})

onBeforeUnmount(() => {
  resizeObserver?.disconnect()
})

const margin = WALK_CHART.margin
const plotWidth = computed(() => Math.max(10, bodyWidth.value - margin.left - margin.right))
const plotHeight = WALK_CHART.height - margin.top - margin.bottom
const clipId = computed(() => `walk-clip-${props.data.metric.key}`)

const xDomain = computed<[number, number]>(() => {
  const start = Math.max(0, props.rangeStart)
  const end = Math.min(Math.max(start, props.nSeconds - 1), props.rangeEnd)
  if (end <= start) return [start, start + 1]
  return [start, end]
})

const xScale = computed(() =>
  scaleLinear()
    .domain(xDomain.value)
    .range([0, plotWidth.value]),
)

const rangeStats = computed(() => {
  const [from, to] = xDomain.value
  let lo = Number.POSITIVE_INFINITY
  let hi = Number.NEGATIVE_INFINITY
  let hasData = false
  for (const series of props.data.series) {
    const end = Math.min(series.values.length - 1, to)
    for (let t = Math.max(0, from); t <= end; t += 1) {
      const value = series.values[t]
      if (!Number.isFinite(value)) continue
      if (value < lo) lo = value
      if (value > hi) hi = value
      hasData = true
    }
  }
  return { lo, hi, hasData }
})

const yScale = computed(() => {
  const current = props.data
  const stats = rangeStats.value
  let lo = stats.hasData ? stats.lo : current.yMin
  let hi = stats.hasData ? stats.hi : current.yMax
  if (current.metric.includeZero) {
    lo = Math.min(0, lo)
    hi = Math.max(0, hi)
  }
  if (!stats.hasData || lo === hi) {
    return scaleLinear()
      .domain([lo, hi === lo ? lo + 1 : hi])
      .range([plotHeight, 0])
  }
  return scaleLinear()
    .domain([lo, hi])
    .nice(WALK_CHART.yTicks)
    .range([plotHeight, 0])
})

const xTicks = computed(() => xScale.value.ticks(WALK_CHART.xTicks))
const yTicks = computed(() => yScale.value.ticks(WALK_CHART.yTicks))

const headX = computed(() => xScale.value(props.currentT))

const halfTimeRect = computed(() => {
  const half = props.halfTime
  if (!half) return null
  const [from, to] = xDomain.value
  const start = Math.max(from, half.start)
  const end = Math.min(to, half.end)
  if (end <= start) return null
  const xs = xScale.value
  const x = xs(start)
  return { x, width: Math.max(0, xs(end) - x) }
})

const paths = computed(() => {
  const xs = xScale.value
  const ys = yScale.value
  const [from, to] = xDomain.value
  return props.data.series.map((series) => ({
    series,
    d: buildWalkPath(series.values, xs, ys, from, to),
  }))
})

interface HeadDot {
  slug: string
  color: string
  dashed: boolean
  x: number
  y: number
  radius: number
}

const headDots = computed<HeadDot[]>(() => {
  const t = props.currentT
  if (t < 0) return []
  const xs = xScale.value
  const ys = yScale.value
  const dots: HeadDot[] = []
  for (const series of props.data.series) {
    if (t >= series.values.length) continue
    const value = series.values[t]
    if (!Number.isFinite(value)) continue
    dots.push({
      slug: series.slug,
      color: series.color,
      dashed: series.dashed,
      x: xs(t),
      y: ys(value),
      radius: series.dashed ? WALK_CHART.dotRadius + 0.5 : WALK_CHART.dotRadius,
    })
  }
  return dots
})

const aggregateSeries = computed(
  () => props.data.series.find((series) => series.slug === 'all') ?? null,
)

const headValue = computed<number | null>(() => {
  const series = aggregateSeries.value
  const t = props.currentT
  if (!series || t < 0 || t >= series.values.length) return null
  const value = series.values[t]
  return Number.isFinite(value) ? value : null
})

const headText = computed(() => {
  if (!props.data.hasData) return '—'
  if (headValue.value === null) return '✕'
  return formatWalkValue(headValue.value, props.data.metric.unit)
})

const headTitle = computed(() => {
  if (!props.data.hasData) return 'No data'
  if (headValue.value === null) return 'Not fillable at this second'
  return `${LABELS.depthLegendAggregate} ${props.data.metric.title.toLowerCase()}: ${headText.value}`
})

function formatTimeLabel(t: number): string {
  if (props.windowStartMs === null) return `${Math.round(t / 60)}m`
  return new Date(props.windowStartMs + t * 1000).toISOString().slice(11, 16)
}
</script>

<template>
  <article class="walk-chart">
    <header class="walk-header">
      <h3 class="walk-title">{{ data.metric.title }}</h3>
      <span class="walk-readout" :class="{ missing: headText === '✕' }" :title="headTitle">
        {{ headText }}
      </span>
    </header>

    <div ref="bodyRef" class="walk-body">
      <svg
        class="walk-svg"
        :width="bodyWidth"
        :height="WALK_CHART.height"
        role="img"
        :aria-label="`${data.metric.title} chart`"
      >
      <defs>
        <clipPath :id="clipId">
          <rect x="0" y="-1" :width="Math.max(0, headX)" :height="plotHeight + 2" />
        </clipPath>
      </defs>

      <g :transform="`translate(${margin.left},${margin.top})`">
        <rect
          v-if="halfTimeRect"
          class="halftime-shade"
          :x="halfTimeRect.x"
          y="0"
          :width="halfTimeRect.width"
          :height="plotHeight"
          :fill="HALFTIME_SHADE.color"
          :fill-opacity="HALFTIME_SHADE.opacity"
          pointer-events="none"
        >
          <title>Half-time</title>
        </rect>
        <g class="grid">
          <line
            v-for="tick in yTicks"
            :key="`ygrid-${tick}`"
            :x1="0"
            :x2="plotWidth"
            :y1="yScale(tick)"
            :y2="yScale(tick)"
            :stroke="THEME_COLORS.grid"
            :stroke-width="WALK_CHART.gridStrokeWidth"
          />
          <line
            v-for="tick in xTicks"
            :key="`xgrid-${tick}`"
            :x1="xScale(tick)"
            :x2="xScale(tick)"
            :y1="0"
            :y2="plotHeight"
            :stroke="THEME_COLORS.grid"
            :stroke-width="WALK_CHART.gridStrokeWidth"
          />
        </g>

        <line
          class="head-guide"
          :x1="headX"
          :x2="headX"
          :y1="0"
          :y2="plotHeight"
          :stroke="THEME_COLORS.muted"
          :stroke-opacity="WALK_CHART.headGuideOpacity"
          :stroke-width="WALK_CHART.axisStrokeWidth"
        />

        <g class="context-lines">
          <path
            v-for="line in paths"
            v-show="line.d"
            :key="`context-${line.series.slug}`"
            :d="line.d"
            fill="none"
            :stroke="line.series.color"
            :stroke-width="
              line.series.dashed ? WALK_CHART.aggregateStrokeWidth : WALK_CHART.contextStrokeWidth
            "
            :stroke-opacity="WALK_CHART.contextOpacity"
            :stroke-dasharray="line.series.dashed ? WALK_CHART.aggregateDash : undefined"
            stroke-linejoin="round"
            stroke-linecap="round"
          />
        </g>

        <g class="bright-lines" :clip-path="`url(#${clipId})`">
          <path
            v-for="line in paths"
            v-show="line.d"
            :key="`bright-${line.series.slug}`"
            :d="line.d"
            fill="none"
            :stroke="line.series.color"
            :stroke-width="
              line.series.dashed ? WALK_CHART.aggregateStrokeWidth : WALK_CHART.brightStrokeWidth
            "
            :stroke-opacity="WALK_CHART.brightOpacity"
            :stroke-dasharray="line.series.dashed ? WALK_CHART.aggregateDash : undefined"
            stroke-linejoin="round"
            stroke-linecap="round"
          />
        </g>

        <g class="head-dots">
          <circle
            v-for="dot in headDots"
            :key="`dot-${dot.slug}`"
            :cx="dot.x"
            :cy="dot.y"
            :r="dot.radius"
            :fill="dot.color"
            :stroke="THEME_COLORS.background"
            :stroke-width="WALK_CHART.dotStrokeWidth"
          />
        </g>

        <g class="axes">
          <line
            :x1="0"
            :x2="plotWidth"
            :y1="plotHeight"
            :y2="plotHeight"
            :stroke="THEME_COLORS.muted"
            :stroke-width="WALK_CHART.axisStrokeWidth"
          />
          <line
            :x1="0"
            :x2="0"
            :y1="0"
            :y2="plotHeight"
            :stroke="THEME_COLORS.muted"
            :stroke-width="WALK_CHART.axisStrokeWidth"
          />

          <g v-for="tick in xTicks" :key="`xtick-${tick}`">
            <line
              :x1="xScale(tick)"
              :x2="xScale(tick)"
              :y1="plotHeight"
              :y2="plotHeight + WALK_CHART.tickLength"
              :stroke="THEME_COLORS.muted"
              :stroke-width="WALK_CHART.axisStrokeWidth"
            />
            <text
              :x="xScale(tick)"
              :y="plotHeight + WALK_CHART.xTickLabelOffset"
              text-anchor="middle"
              :fill="THEME_COLORS.muted"
              :font-size="WALK_CHART.tickFontSize"
            >
              {{ formatTimeLabel(tick) }}
            </text>
          </g>

          <g v-for="tick in yTicks" :key="`ytick-${tick}`">
            <line
              :x1="-WALK_CHART.tickLength"
              :x2="0"
              :y1="yScale(tick)"
              :y2="yScale(tick)"
              :stroke="THEME_COLORS.muted"
              :stroke-width="WALK_CHART.axisStrokeWidth"
            />
            <text
              :x="WALK_CHART.yTickLabelOffset"
              :y="yScale(tick)"
              dy="0.32em"
              text-anchor="end"
              :fill="THEME_COLORS.muted"
              :font-size="WALK_CHART.tickFontSize"
            >
              {{ formatWalkTick(tick, data.metric.unit, yTicks) }}
            </text>
          </g>
        </g>
      </g>
      </svg>
    </div>
  </article>
</template>

<style scoped>
.walk-chart {
  display: flex;
  flex-direction: column;
  gap: var(--walk-body-gap);
  padding: var(--walk-header-padding);
  border: none;
  border-radius: 0;
  background: var(--color-panel);
  min-width: 0;
}

.walk-header {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--space-sm);
}

.walk-title {
  margin: 0;
  font-size: var(--font-md);
  font-weight: var(--weight-medium);
  color: var(--color-text);
}

.walk-readout {
  font-family: var(--font-mono);
  font-size: var(--font-readout);
  font-weight: var(--weight-medium);
  font-variant-numeric: tabular-nums;
  color: var(--color-text-strong);
  white-space: nowrap;
}

.walk-readout.missing {
  color: var(--color-ask);
}

.walk-body {
  min-width: 0;
  overflow: hidden;
}

.walk-svg {
  display: block;
  max-width: 100%;
}

.walk-svg text {
  font-family: var(--font-mono);
  font-variant-numeric: tabular-nums;
}
</style>
