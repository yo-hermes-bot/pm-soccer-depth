<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { scaleLinear } from 'd3-scale'
import {
  buildWalkPath,
  computeWalkDomain,
  formatWalkTick,
  formatWalkValue,
  type WalkMetricData,
} from '../../charts/walk'
import { compareAxisTickLabel, getCompareTimeTicks } from '../../charts/compareCharts'
import {
  CHART_HOVER,
  COMPARE_CHART,
  HALFTIME_SHADE,
  LABELS,
  TABLE_CHART,
  THEME_COLORS,
  WALK_CHART,
} from '../../shared/constants'
import { clamp, formatClock, type PhaseTimes } from '../../shared/compare'
import {
  clearHoverSec,
  hoverReadoutLeftPx,
  setHoverSec,
  useChartHover,
  type ChartHoverItem,
} from '../../shared/chartHover'
import ChartHoverReadout from '../../shared/ChartHoverReadout.vue'

const props = withDefaults(
  defineProps<{
    data: WalkMetricData
    currentT: number
    nSeconds: number
    rangeStart: number
    rangeEnd: number
    phases: PhaseTimes | null
    goalTimes: number[]
    showTimeLabels?: boolean
  }>(),
  { showTimeLabels: true },
)

const emit = defineEmits<{
  seek: [sec: number]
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
  clearHoverSec(hoverSource.value)
})

const margin = WALK_CHART.margin
const plotWidth = computed(() => Math.max(10, bodyWidth.value - margin.left - margin.right))
const chartHeight = computed(() =>
  props.showTimeLabels
    ? WALK_CHART.height
    : WALK_CHART.height - (margin.bottom - WALK_CHART.noLabelMarginBottom),
)
const plotHeight = computed(
  () =>
    chartHeight.value -
    margin.top -
    (props.showTimeLabels ? margin.bottom : WALK_CHART.noLabelMarginBottom),
)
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

const yDomain = computed<[number, number]>(() => {
  const [from, to] = xDomain.value
  return computeWalkDomain(
    props.data.metric.key,
    props.data.series.map((series) => series.values),
    from,
    to,
  )
})

const yScale = computed(() =>
  scaleLinear().domain(yDomain.value).range([plotHeight.value, 0]).clamp(true),
)

const xTicks = computed(() => {
  const [from, to] = xDomain.value
  const ticks = getCompareTimeTicks(props.phases, from, to, 0, plotWidth.value)
  return ticks.length > 0 ? ticks : xScale.value.ticks(WALK_CHART.xTicks)
})
const yTicks = computed(() => yScale.value.ticks(WALK_CHART.yTicks))

const headX = computed(() => xScale.value(props.currentT))

const halfTimeRect = computed(() => {
  const phases = props.phases
  if (!phases) return null
  const [from, to] = xDomain.value
  const start = Math.max(from, phases.halfTime)
  const end = Math.min(to, phases.secondHalf)
  if (end <= start) return null
  const xs = xScale.value
  const x = xs(start)
  return { x, width: Math.max(0, xs(end) - x) }
})

const goalLines = computed(() => {
  const [from, to] = xDomain.value
  return props.goalTimes
    .filter((t) => t >= from && t <= to)
    .map((t) => ({ t, x: xScale.value(t) }))
})

interface CappedMarker {
  key: string
  points: string
  color: string
}

const cappedMarkers = computed<CappedMarker[]>(() => {
  const [lo, hi] = yDomain.value
  const [from, to] = xDomain.value
  const xs = xScale.value
  const size = WALK_CHART.cappedMarkerSize
  const markers: CappedMarker[] = []
  const lastMarkerX = new Map<string, number>()
  for (const series of props.data.series) {
    const end = Math.min(series.values.length - 1, to)
    let runStart = -1
    let runEdge: 'top' | 'bottom' | null = null
    const flush = (runEnd: number) => {
      if (runStart < 0 || runEdge === null) return
      const edge = runEdge
      const start = runStart
      runStart = -1
      runEdge = null
      const mid = Math.round((start + runEnd) / 2)
      const x = xs(mid)
      const cellKey = `${series.slug}-${edge}`
      const lastX = lastMarkerX.get(cellKey)
      if (lastX !== undefined && x - lastX < COMPARE_CHART.markCellPixels) return
      lastMarkerX.set(cellKey, x)
      const points =
        edge === 'top'
          ? `${x - size},${1 + size} ${x + size},${1 + size} ${x},1`
          : `${x - size},${plotHeight.value - 1 - size} ${x + size},${plotHeight.value - 1 - size} ${x},${plotHeight.value - 1}`
      markers.push({ key: `${series.slug}-${edge}-${start}`, points, color: series.color })
    }
    for (let t = Math.max(0, from); t <= end; t += 1) {
      const value = series.values[t]
      const tol = WALK_CHART.cappedTolerance
      const edge = !Number.isFinite(value)
        ? null
        : value > hi + tol
          ? 'top'
          : value < lo - tol
            ? 'bottom'
            : null
      if (edge === null) {
        flush(t - 1)
      } else if (edge !== runEdge) {
        flush(t - 1)
        runStart = t
        runEdge = edge
      }
    }
    flush(end)
  }
  return markers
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

const hoverState = useChartHover()
const hoverSource = computed(() => `walk-${props.data.metric.key}`)
const isHoverSource = computed(() => hoverState.value?.source === hoverSource.value)

const hoverT = computed<number | null>(() => {
  const sec = hoverState.value?.sec
  if (sec == null) return null
  const [from, to] = xDomain.value
  return sec >= from && sec <= to ? sec : null
})

const hoverX = computed(() => (hoverT.value == null ? null : xScale.value(hoverT.value)))

const hoverDots = computed<HeadDot[]>(() => {
  const t = hoverT.value
  if (t == null) return []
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

const hoverReadoutItems = computed<ChartHoverItem[]>(() => {
  const t = hoverT.value
  if (t == null) return []
  return props.data.series.map((series) => {
    const value = t < series.values.length ? series.values[t] : Number.NaN
    return {
      key: series.slug,
      label: series.label,
      color: series.color,
      value: Number.isFinite(value)
        ? formatWalkValue(value, props.data.metric.unit)
        : props.data.hasData
          ? '✕'
          : TABLE_CHART.missingValue,
    }
  })
})

const hoverTimeLabel = computed(() =>
  hoverT.value == null ? '' : formatClock(hoverT.value, props.phases),
)

const hoverReadoutStyle = computed<Record<string, string>>((): Record<string, string> => {
  const x = hoverX.value
  if (x == null) return {}
  const readoutWidth = Math.min(CHART_HOVER.walkReadoutWidthPx, bodyWidth.value)
  const left = hoverReadoutLeftPx(margin.left + x, 0, bodyWidth.value, readoutWidth)
  return {
    left: `${left}px`,
    top: `${margin.top}px`,
    width: `${readoutWidth}px`,
  }
})

function secAtPointer(event: PointerEvent, rect: DOMRect): number {
  const [from, to] = xDomain.value
  const plotX = event.clientX - rect.left - margin.left
  return clamp(Math.round(xScale.value.invert(plotX)), from, to)
}

function onPointerMove(event: PointerEvent): void {
  const target = event.currentTarget as HTMLElement
  setHoverSec(secAtPointer(event, target.getBoundingClientRect()), hoverSource.value)
}

function onPointerLeave(): void {
  clearHoverSec(hoverSource.value)
}

function onClick(event: PointerEvent): void {
  const target = event.currentTarget as HTMLElement
  emit('seek', secAtPointer(event, target.getBoundingClientRect()))
}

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

function tickLabel(t: number): string {
  return compareAxisTickLabel(t, props.phases)
}

function tickAnchor(index: number): 'start' | 'middle' | 'end' {
  if (index === 0) return 'start'
  if (index === xTicks.value.length - 1) return 'end'
  return 'middle'
}
</script>

<template>
  <article class="walk-chart">
    <header class="walk-header">
      <h3 class="walk-title">{{ data.metric.title }}</h3>
      <span class="walk-readout" :class="{ missing: headText === '✕' }" :title="headTitle">
        <span class="walk-readout-label">{{ LABELS.depthLegendAggregate }}</span>
        {{ headText }}
      </span>
    </header>

    <div
      ref="bodyRef"
      class="walk-body"
      @pointermove="onPointerMove"
      @pointerleave="onPointerLeave"
      @click="onClick"
    >
      <svg
        class="walk-svg"
        :width="bodyWidth"
        :height="chartHeight"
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
        <line
          v-for="goal in goalLines"
          :key="`goal-${goal.t}`"
          :x1="goal.x"
          :x2="goal.x"
          y1="0"
          :y2="plotHeight"
          :stroke="THEME_COLORS.muted"
          :stroke-width="WALK_CHART.gridStrokeWidth"
          :stroke-dasharray="WALK_CHART.goalDash"
          pointer-events="none"
        />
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

        <line
          v-if="hoverX != null"
          data-chart-hover
          class="hover-guide"
          :x1="hoverX"
          :x2="hoverX"
          y1="0"
          :y2="plotHeight"
          :stroke="THEME_COLORS.text"
          :stroke-width="CHART_HOVER.strokeWidth"
          :stroke-dasharray="CHART_HOVER.dash"
          pointer-events="none"
        />

        <g class="hover-dots" data-chart-hover pointer-events="none">
          <circle
            v-for="dot in hoverDots"
            :key="`hover-${dot.slug}`"
            :cx="dot.x"
            :cy="dot.y"
            :r="dot.radius"
            :fill="dot.color"
            :stroke="THEME_COLORS.background"
            :stroke-width="WALK_CHART.dotStrokeWidth"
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

        <g class="capped-markers" pointer-events="none">
          <polygon
            v-for="marker in cappedMarkers"
            :key="marker.key"
            :points="marker.points"
            :fill="marker.color"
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

          <g v-if="showTimeLabels" v-for="(tick, tickIndex) in xTicks" :key="`xtick-${tick}`">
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
              :text-anchor="tickAnchor(tickIndex)"
              :fill="THEME_COLORS.muted"
              :font-size="WALK_CHART.tickFontSize"
            >
              {{ tickLabel(tick) }}
            </text>
          </g>

          <g v-for="tick in yTicks" :key="`ytick-${tick}`">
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
      <ChartHoverReadout
        v-if="hoverT != null && isHoverSource"
        :time-label="hoverTimeLabel"
        :items="hoverReadoutItems"
        :position-style="hoverReadoutStyle"
      />
    </div>
  </article>
</template>

<style scoped>
.walk-chart {
  display: flex;
  flex-direction: column;
  gap: var(--walk-body-gap);
  padding: var(--walk-header-padding);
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
  color: var(--color-muted);
}

.walk-readout-label {
  margin-right: var(--space-2xs);
  font-family: var(--font-family);
  font-size: var(--font-xs);
  font-weight: var(--weight-medium);
  color: var(--color-muted);
}

.walk-body {
  position: relative;
  min-width: 0;
  overflow: hidden;
  cursor: crosshair;
}

.walk-svg {
  display: block;
  max-width: 100%;
}

.walk-svg text {
  font-family: var(--font-mono);
  font-variant-numeric: tabular-nums;
}

@media (max-width: 767px) {
  .walk-title {
    white-space: nowrap;
  }
}
</style>
