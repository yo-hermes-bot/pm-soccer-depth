<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { scaleLinear } from 'd3-scale'
import { line } from 'd3-shape'
import {
  CHART_HOVER,
  COMPARE_CHART,
  COMPARE_CHART_LABELS,
  HALFTIME_SHADE,
  THEME_COLORS,
  VENUE_COLORS,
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
import {
  compareAxisTickLabel,
  formatCompareTick,
  formatCompareValue,
  getCompareTimeTicks,
  resolveCompareSeries,
  type CompareChartRow,
  type CompareRowAt,
  type CompareChartSample,
} from '../../charts/compareCharts'
import { useCompareStore } from '../../stores/compare'

const props = withDefaults(
  defineProps<{
    rowDef: CompareChartRow
    venueSlug: string
    panelLabel: string
    venueIndex: number | null
    rowAt: CompareRowAt
    samples: CompareChartSample[]
    domain: [number, number]
    windowStart: number
    windowEnd: number
    goalTimes: number[]
    refValue: number | null
    showTimeLabels?: boolean
  }>(),
  { showTimeLabels: true },
)

const store = useCompareStore()
const containerRef = ref<HTMLElement | null>(null)
const containerWidth = ref(480)
let resizeObserver: ResizeObserver | null = null

let uidSeed = 0
const clipId = `compare-chart-clip-${(uidSeed += 1)}-${Math.random().toString(36).slice(2, 8)}`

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
  clearHoverSec(hoverSource.value)
})

const width = computed(() => Math.max(120, containerWidth.value))
const margin = COMPARE_CHART.margin
const bottomMargin = computed(() =>
  props.showTimeLabels ? margin.bottom : COMPARE_CHART.noLabelMarginBottom,
)
const height = computed(
  () => COMPARE_CHART.height - (margin.bottom - bottomMargin.value),
)
const hasMarks = computed(() => props.rowDef.series.some((s) => s.unfillable))
const top = computed(() => (hasMarks.value ? COMPARE_CHART.marksTop : margin.top))
const plotBottom = computed(() => height.value - bottomMargin.value)
const plotLeft = margin.left
const plotWidth = computed(() => Math.max(1, width.value - margin.right - plotLeft))

const xScale = computed(() =>
  scaleLinear()
    .domain([props.windowStart, props.windowEnd])
    .range([plotLeft, width.value - margin.right]),
)

const yScale = computed(() =>
  scaleLinear()
    .domain(props.domain)
    .range([plotBottom.value, top.value])
    .clamp(true),
)

const xTicks = computed(() => {
  const phases = store.phases as PhaseTimes | null
  return getCompareTimeTicks(
    phases,
    props.windowStart,
    props.windowEnd,
    plotLeft,
    plotWidth.value,
  )
})

const yTicks = computed(() => yScale.value.ticks(5))

const resolvedSeries = computed(() => resolveCompareSeries(props.rowDef, props.venueSlug))
const venueColor = computed(() => VENUE_COLORS[props.venueSlug] ?? THEME_COLORS.muted)

const paths = computed(() => {
  const xs = xScale.value
  const ys = yScale.value
  return props.rowDef.series.map((_, seriesIndex) => {
    const data = props.samples.map((sample) => ({
      t: sample.t,
      value: sample.values[seriesIndex],
    }))
    return (
      line<{ t: number; value: number | null }>()
        .defined((d) => d.value != null)
        .x((d) => xs(d.t))
        .y((d) => ys(d.value as number))(data) ?? ''
    )
  })
})

const goalLines = computed(() =>
  props.goalTimes
    .filter((t) => t >= props.windowStart && t <= props.windowEnd)
    .map((t) => ({ t, x: xScale.value(t) })),
)

const halfTimeRect = computed(() => {
  const phases = store.phases as PhaseTimes | null
  if (!phases) return null
  const start = Math.max(props.windowStart, phases.halfTime)
  const end = Math.min(props.windowEnd, phases.secondHalf)
  if (end <= start) return null
  const x = xScale.value(start)
  return { x, width: Math.max(0, xScale.value(end) - x) }
})

const drawOrder = computed(() => {
  const indices = props.rowDef.series.map((_, index) => index)
  const isSlip = props.rowDef.key === 'buySlippage' || props.rowDef.key === 'sellSlippage'
  return isSlip ? [...indices].reverse() : indices
})

const currentSec = computed(() => store.currentSec)
const insideWindow = computed(
  () =>
    currentSec.value >= props.windowStart &&
    currentSec.value <= props.windowEnd,
)
const currentX = computed(() => xScale.value(currentSec.value))
const clipped = computed(() =>
  clamp(currentSec.value, props.windowStart, props.windowEnd),
)
const clipWidth = computed(() =>
  Math.max(0, xScale.value(clipped.value) - plotLeft),
)
const currentT = computed(() => Math.round(currentSec.value))
const currentRow = computed(() =>
  props.venueIndex == null ? null : props.rowAt(props.venueIndex, currentT.value),
)

const readouts = computed(() =>
  props.rowDef.series.map((series, index) => {
    const row = currentRow.value
    const value = series.value(row)
    const unfillable = series.unfillable?.(row) ?? false
    const text = unfillable
      ? '✕'
      : value == null
        ? COMPARE_CHART_LABELS.na
        : formatCompareValue(value, props.rowDef.format)
    return {
      key: series.key,
      label: series.label,
      color: resolvedSeries.value[index]?.textColor ?? series.color,
      lineColor: resolvedSeries.value[index]?.lineColor ?? series.color,
      text,
      unfillable,
      value: insideWindow.value ? value : null,
    }
  }),
)

const stackedHead = computed(() =>
  ['price', 'liquidity', 'buySlippage', 'sellSlippage'].includes(props.rowDef.key),
)

const dots = computed(() =>
  props.rowDef.series.map((series, index) => {
    const value = series.value(currentRow.value)
    return {
      key: series.key,
      color: resolvedSeries.value[index]?.lineColor ?? series.color,
      cx: currentX.value,
      cy: value == null ? 0 : yScale.value(value),
      visible: value != null && insideWindow.value,
    }
  }),
)

const hoverState = useChartHover()
const hoverSource = computed(() => `metric-${props.rowDef.key}-${props.venueSlug}`)
const isHoverSource = computed(() => hoverState.value?.source === hoverSource.value)

const hoverT = computed<number | null>(() => {
  const sec = hoverState.value?.sec
  if (sec == null) return null
  const t = Math.round(sec)
  return t >= props.windowStart && t <= props.windowEnd ? t : null
})

const hoverX = computed(() => (hoverT.value == null ? null : xScale.value(hoverT.value)))

const hoverRow = computed(() =>
  hoverT.value == null || props.venueIndex == null
    ? null
    : props.rowAt(props.venueIndex, hoverT.value),
)

const hoverItems = computed<ChartHoverItem[]>(() => {
  if (hoverT.value == null) return []
  const row = hoverRow.value
  return props.rowDef.series.map((series, index) => {
    const value = series.value(row)
    const text = series.unfillable?.(row)
      ? COMPARE_CHART_LABELS.cantFill
      : value == null
        ? COMPARE_CHART_LABELS.na
        : formatCompareValue(value, props.rowDef.format)
    return {
      key: series.key,
      label: series.label,
      color: resolvedSeries.value[index]?.lineColor ?? series.color,
      value: text,
    }
  })
})

const hoverDots = computed(() => {
  if (hoverT.value == null) return []
  const row = hoverRow.value
  const ys = yScale.value
  return props.rowDef.series.flatMap((series, index) => {
    const value = series.value(row)
    if (value == null) return []
    return [
      {
        key: series.key,
        color: resolvedSeries.value[index]?.lineColor ?? series.color,
        cx: hoverX.value as number,
        cy: ys(value),
      },
    ]
  })
})

const hoverTimeLabel = computed(() =>
  hoverT.value == null
    ? ''
    : formatClock(hoverT.value, store.phases as PhaseTimes | null),
)

const hoverReadoutStyle = computed<Record<string, string>>((): Record<string, string> => {
  const x = hoverX.value
  if (x == null) return {}
  const readoutWidth = Math.min(CHART_HOVER.compareReadoutWidthPx, plotWidth.value)
  const left = hoverReadoutLeftPx(x, plotLeft, plotWidth.value, readoutWidth)
  return {
    left: `${left}px`,
    top: `${top.value}px`,
    width: `${readoutWidth}px`,
  }
})

function secAtPointer(event: PointerEvent, rect: DOMRect): number {
  return clamp(
    Math.round(xScale.value.invert(event.clientX - rect.left)),
    props.windowStart,
    props.windowEnd,
  )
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
  store.pause()
  store.seek(secAtPointer(event, target.getBoundingClientRect()))
  store.syncTimeToUrl()
}

const marks = computed(() => {
  if (!hasMarks.value) return []
  const result: Array<{ key: string; x: number; y: number; color: string }> = []
  const start = Math.ceil(props.windowStart)
  const end = Math.floor(props.windowEnd)
  if (props.venueIndex == null) return result
  const xs = xScale.value
  props.rowDef.series.forEach((series, seriesIndex) => {
    if (!series.unfillable) return
    const bins = new Set<number>()
    for (let t = start; t <= end; t += 1) {
      if (series.unfillable(props.rowAt(props.venueIndex as number, t))) {
        bins.add(Math.floor((xs(t) - plotLeft) / COMPARE_CHART.markCellPixels))
      }
    }
    bins.forEach((bin) => {
      result.push({
        key: `${series.key}-${bin}`,
        x: plotLeft + 3.5 + bin * COMPARE_CHART.markCellPixels,
        y: 10 + seriesIndex * COMPARE_CHART.markRowHeight,
        color: resolvedSeries.value[seriesIndex]?.lineColor ?? series.color,
      })
    })
  })
  return result
})

const yAxisLabel = computed(() => (value: number) =>
  formatCompareTick(value, props.rowDef.format),
)

function tickLabel(sec: number): string {
  const phases = store.phases as PhaseTimes | null
  return compareAxisTickLabel(sec, phases) || formatClock(sec, phases)
}
</script>

<template>
  <section class="metric-chart">
    <div class="chart-head" :class="{ 'chart-head--stacked': stackedHead }">
      <h3 class="chart-title">
        <span class="chart-venue" :style="{ color: venueColor }">{{ panelLabel }}, </span
        ><span class="chart-title-text">{{ rowDef.title }}</span>
      </h3>
      <div class="readouts">
        <span
          v-for="item in readouts"
          :key="item.key"
          :style="{ color: item.color }"
          :title="item.unfillable ? COMPARE_CHART_LABELS.cantFill : undefined"
        >
          <span class="readout-key" :style="{ background: item.lineColor }" aria-hidden="true" />
          {{ item.label }} <span class="readout-value">{{ item.text }}</span
          ><span v-if="item.unfillable" class="sr-only"> can’t fill</span>
        </span>
      </div>
    </div>

    <div
      ref="containerRef"
      class="chart-body"
      @pointermove="onPointerMove"
      @pointerleave="onPointerLeave"
      @click="onClick"
    >
      <svg
        :width="width"
        :height="height"
        role="img"
        :aria-label="`${panelLabel} ${rowDef.title}`"
      >
        <defs>
          <clipPath :id="clipId">
            <rect
              :x="plotLeft"
              y="0"
              :height="height"
              :width="clipWidth"
            />
          </clipPath>
        </defs>

        <rect
          v-if="halfTimeRect"
          :x="halfTimeRect.x"
          :y="top"
          :width="halfTimeRect.width"
          :height="plotBottom - top"
          :fill="HALFTIME_SHADE.color"
          :fill-opacity="HALFTIME_SHADE.opacity"
          pointer-events="none"
        />

        <g class="grid">
          <line
            v-for="tick in yTicks"
            :key="`yg-${tick}`"
            :x1="plotLeft"
            :x2="width - margin.right"
            :y1="yScale(tick)"
            :y2="yScale(tick)"
            class="grid-line"
          />
        </g>

        <line
          v-for="goal in goalLines"
          :key="`goal-${goal.t}`"
          :x1="goal.x"
          :x2="goal.x"
          :y1="top"
          :y2="plotBottom"
          class="goal-line"
        />

        <path
          v-for="index in drawOrder"
          :key="`ctx-${index}`"
          :d="paths[index]"
          fill="none"
          stroke="var(--color-muted)"
          :stroke-opacity="COMPARE_CHART.contextOpacity"
        />

        <path
          v-for="index in drawOrder"
          :key="`line-${index}`"
          :d="paths[index]"
          fill="none"
          :stroke="resolvedSeries[index]?.lineColor"
          :stroke-width="resolvedSeries[index]?.strokeWidth ?? COMPARE_CHART.lineWidth"
          :clip-path="`url(#${clipId})`"
        />

        <text
          v-for="mark in marks"
          :key="mark.key"
          :x="mark.x"
          :y="mark.y"
          text-anchor="middle"
          class="cant-fill-mark"
          :style="{ fill: mark.color }"
        >
          ✕
        </text>

        <template v-if="refValue != null">
          <line
            :x1="plotLeft"
            :x2="width - margin.right"
            :y1="yScale(refValue)"
            :y2="yScale(refValue)"
            class="ref-line"
          />
          <text
            :x="width - margin.right - 2"
            :y="yScale(refValue) - 3"
            text-anchor="end"
            class="ref-label"
          >
            {{ COMPARE_CHART_LABELS.referencePrefix
            }}{{ formatCompareValue(refValue, rowDef.format) }}
          </text>
        </template>

        <line
          :x1="currentX"
          :x2="currentX"
          :y1="top"
          :y2="plotBottom"
          class="current-line"
          :opacity="insideWindow ? COMPARE_CHART.currentOpacity : 0"
        />

        <circle
          v-for="index in drawOrder"
          :key="`dot-${dots[index].key}`"
          :cx="dots[index].cx"
          :cy="dots[index].cy"
          :r="COMPARE_CHART.headRadius"
          :style="{ fill: dots[index].color }"
          :display="dots[index].visible ? undefined : 'none'"
        />

        <line
          v-if="hoverX != null"
          data-chart-hover
          class="hover-line"
          :x1="hoverX"
          :x2="hoverX"
          :y1="top"
          :y2="plotBottom"
          :stroke="THEME_COLORS.text"
          :stroke-width="CHART_HOVER.strokeWidth"
          :stroke-dasharray="CHART_HOVER.dash"
          pointer-events="none"
        />

        <g data-chart-hover pointer-events="none">
          <circle
            v-for="dot in hoverDots"
            :key="`hover-${dot.key}`"
            :cx="dot.cx"
            :cy="dot.cy"
            :r="COMPARE_CHART.headRadius"
            :style="{ fill: dot.color }"
          />
        </g>

        <g class="axis">
          <line
            :x1="plotLeft"
            :x2="width - margin.right"
            :y1="plotBottom"
            :y2="plotBottom"
            class="axis-line"
          />
          <g v-if="showTimeLabels" v-for="(tick, tickIndex) in xTicks" :key="`xt-${tick}`">
            <line
              :x1="xScale(tick)"
              :x2="xScale(tick)"
              :y1="plotBottom"
              :y2="plotBottom + 4"
              class="axis-line"
            />
            <text
              :x="xScale(tick)"
              :y="plotBottom + 14"
              :text-anchor="
                tickIndex === 0 ? 'start' : tickIndex === xTicks.length - 1 ? 'end' : 'middle'
              "
            >
              {{ tickLabel(tick) }}
            </text>
          </g>
          <g v-for="tick in yTicks" :key="`yt-${tick}`">
            <text
              :x="plotLeft - 6"
              :y="yScale(tick)"
              dy="0.32em"
              text-anchor="end"
            >
              {{ yAxisLabel(tick) }}
            </text>
          </g>
        </g>
      </svg>
      <ChartHoverReadout
        v-if="hoverT != null && isHoverSource"
        :time-label="hoverTimeLabel"
        :items="hoverItems"
        :position-style="hoverReadoutStyle"
      />
    </div>
  </section>
</template>

<style scoped>
.metric-chart {
  display: flex;
  flex-direction: column;
  gap: var(--space-2xs);
  min-width: 0;
  padding: var(--space-sm) var(--space-lg) var(--space-2xs);
  background: var(--color-panel);
}

.chart-head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: var(--space-2xs) var(--space-xs);
}

@media (max-width: 1100px) {
  .chart-head--stacked {
    min-height: calc(var(--font-md) * var(--leading-snug) * 2 + var(--space-2xs));
  }

  .chart-head--stacked .chart-title {
    flex: 1 1 100%;
  }
}

.sr-only {
  position: absolute;
  width: var(--sr-only-size);
  height: var(--sr-only-size);
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
}

.chart-title {
  margin: 0;
  font-family: var(--font-family);
  font-size: var(--font-md);
  font-weight: var(--weight-medium);
  line-height: var(--leading-snug);
  color: var(--color-text);
}

.chart-venue {
  display: none;
}

.readouts {
  display: flex;
  flex-wrap: wrap;
  gap: 0 var(--space-2xs);
  font-size: var(--font-xs);
  font-weight: var(--weight-medium);
  font-variant-numeric: tabular-nums;
  line-height: var(--leading-snug);
}

@media (max-width: 767px) {
  .chart-venue {
    display: inline;
  }

  .chart-title-text {
    text-transform: lowercase;
  }
}

.readout-value {
  font-family: var(--font-mono);
}

.readout-key {
  display: inline-block;
  width: 10px;
  height: 3px;
  margin-right: var(--space-3xs);
  border-radius: var(--radius-xs);
  vertical-align: middle;
}

.chart-body {
  position: relative;
  min-width: 0;
  overflow: hidden;
  cursor: crosshair;
}

.chart-body svg {
  display: block;
  max-width: 100%;
}

.chart-body text {
  font-family: var(--font-mono);
  font-size: var(--font-xs);
  font-variant-numeric: tabular-nums;
  fill: var(--color-muted);
}

.grid-line {
  stroke: var(--color-grid);
  stroke-width: 1;
}

.axis-line {
  stroke: var(--color-muted);
  stroke-width: 1;
}

.goal-line,
.ref-line {
  stroke: var(--color-muted);
  stroke-width: 1;
  stroke-dasharray: 2 3;
}

.ref-line {
  stroke: var(--color-text);
}

.chart-body .ref-label {
  font-family: var(--font-family);
  fill: var(--color-text);
}

.current-line {
  stroke: var(--color-text);
  stroke-width: 1;
}

.cant-fill-mark {
  font-size: var(--font-xs);
}
</style>
