<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import {
  CHART_HOVER,
  COMPARE_CHART_LABELS,
  COMPARE_HEATMAP,
  COMPARE_HEATMAP_LABELS,
  HALFTIME_SHADE,
  THEME_PALETTES,
} from '../../shared/constants'
import { clamp, formatClock, formatMid } from '../../shared/compare'
import {
  clearHoverSec,
  hoverReadoutLeftPx,
  setHoverSec,
  useChartHover,
  type ChartHoverItem,
} from '../../shared/chartHover'
import ChartHoverReadout from '../../shared/ChartHoverReadout.vue'
import {
  compareHeatmapLabels,
  type CompareHeatmapVenueData,
} from '../../charts/compareHeatmap'
import { useCompareStore } from '../../stores/compare'

const props = defineProps<{
  panel: CompareHeatmapVenueData
  goalTimes: number[]
}>()

const store = useCompareStore()
const canvasRef = ref<HTMLCanvasElement | null>(null)
const wrapRef = ref<HTMLElement | null>(null)
const wrapWidth = ref<number>(COMPARE_HEATMAP.width)
let resizeObserver: ResizeObserver | null = null

const lo = computed(() => props.panel.grid.lo)
const hi = computed(() => props.panel.grid.hi)
const yLabels = computed(() => compareHeatmapLabels(lo.value, hi.value))

const currentPct = computed(() => {
  const span = store.windowEnd - store.windowStart
  if (span <= 0) return 0
  return clamp(((store.currentSec - store.windowStart) / span) * 100, 0, 100)
})
const currentInside = computed(
  () => store.currentSec >= store.windowStart && store.currentSec <= store.windowEnd,
)

function pctAt(t: number): number {
  const span = store.windowEnd - store.windowStart
  if (span <= 0) return 0
  return clamp(((t - store.windowStart) / span) * 100, 0, 100)
}

const halfTimeSpan = computed<{ left: number; width: number } | null>(() => {
  const phases = store.phases
  if (!phases) return null
  const start = Math.max(store.windowStart, phases.halfTime)
  const end = Math.min(store.windowEnd, phases.secondHalf)
  if (end <= start) return null
  const left = pctAt(start)
  return { left, width: Math.max(0, pctAt(end) - left) }
})

const goalPcts = computed(() =>
  props.goalTimes
    .filter((t) => t >= store.windowStart && t <= store.windowEnd)
    .map((t) => ({ t, pct: pctAt(t) })),
)

const hoverState = useChartHover()
const hoverSource = computed(() => `heatmap-${props.panel.key}-${props.panel.slug}`)
const isHoverSource = computed(() => hoverState.value?.source === hoverSource.value)

const hoverT = computed<number | null>(() => {
  const sec = hoverState.value?.sec
  if (sec == null) return null
  const t = Math.round(sec)
  return t >= store.windowStart && t <= store.windowEnd ? t : null
})

const hoverPct = computed(() => (hoverT.value == null ? null : pctAt(hoverT.value)))

function formatLevelCount(count: number | null | undefined): string {
  return count == null || !Number.isFinite(count) || count < 0
    ? COMPARE_HEATMAP_LABELS.noValue
    : String(count)
}

const hoverItems = computed<ChartHoverItem[]>(() => {
  const t = hoverT.value
  if (t == null) return []
  const span = store.windowEnd - store.windowStart
  const grid = props.panel.grid
  let mid: number | null = null
  let bidLevels: number | null = null
  let askLevels: number | null = null
  if (span > 0 && grid.width > 0) {
    const column = clamp(
      Math.round(((t - store.windowStart) / span) * (grid.width - 1)),
      0,
      grid.width - 1,
    )
    const value = grid.mids[column]
    mid = Number.isFinite(value) ? value : null
    const bidCount = grid.bidLevels[column]
    bidLevels = bidCount != null && bidCount >= 0 ? bidCount : null
    const askCount = grid.askLevels[column]
    askLevels = askCount != null && askCount >= 0 ? askCount : null
  }
  const totalLevels = bidLevels == null || askLevels == null ? null : bidLevels + askLevels
  return [
    { key: 'mid', label: COMPARE_CHART_LABELS.mid, value: formatMid(mid) },
    {
      key: 'bidLevels',
      label: COMPARE_HEATMAP_LABELS.bidLevels,
      value: formatLevelCount(bidLevels),
    },
    {
      key: 'askLevels',
      label: COMPARE_HEATMAP_LABELS.askLevels,
      value: formatLevelCount(askLevels),
    },
    {
      key: 'totalLevels',
      label: COMPARE_HEATMAP_LABELS.totalLevels,
      value: formatLevelCount(totalLevels),
    },
  ]
})

const hoverTimeLabel = computed(() =>
  hoverT.value == null ? '' : formatClock(hoverT.value, store.phases),
)

const hoverReadoutStyle = computed<Record<string, string>>((): Record<string, string> => {
  const pct = hoverPct.value
  if (pct == null) return {}
  const readoutWidth = Math.min(CHART_HOVER.heatmapReadoutWidthPx, wrapWidth.value)
  const left = hoverReadoutLeftPx((pct / 100) * wrapWidth.value, 0, wrapWidth.value, readoutWidth)
  return {
    left: `${left}px`,
    top: '0px',
    width: `${readoutWidth}px`,
  }
})

function secAtPointer(event: PointerEvent, rect: DOMRect): number {
  const span = store.windowEnd - store.windowStart
  if (span <= 0 || rect.width <= 0) return store.windowStart
  const pct = clamp((event.clientX - rect.left) / rect.width, 0, 1)
  return clamp(Math.round(store.windowStart + pct * span), store.windowStart, store.windowEnd)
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

function cssColor(canvas: HTMLCanvasElement, name: string, fallback: string): string {
  const value = getComputedStyle(canvas).getPropertyValue(name).trim()
  return value || fallback
}

function draw(): void {
  const canvas = canvasRef.value
  if (!canvas) return
  const grid = props.panel.grid
  const width = grid.width
  const height = grid.height
  if (canvas.width !== width) canvas.width = width
  if (canvas.height !== height) canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) return

  ctx.clearRect(0, 0, width, height)
  ctx.globalAlpha = 1
  if (grid.hi < grid.lo) return

  const bidColor = cssColor(canvas, '--color-bid', THEME_PALETTES.dark.bid)
  const askColor = cssColor(canvas, '--color-ask', THEME_PALETTES.dark.ask)
  const fgColor = cssColor(canvas, '--color-text', THEME_PALETTES.dark.fg)
  const h = height / (grid.hi - grid.lo + 1)

  for (let px = 0; px < width; px += 1) {
    const bidColumn = grid.bidColumns[px]
    const askColumn = grid.askColumns[px]
    if (!bidColumn || !askColumn) continue
    const mid = grid.mids[px]
    for (let p = grid.lo; p <= grid.hi; p += 1) {
      const bidAlpha = bidColumn[p] ?? 0
      if (bidAlpha > 0) {
        ctx.globalAlpha = bidAlpha
        ctx.fillStyle = bidColor
        ctx.fillRect(px, (grid.hi - p) * h, 1, Math.ceil(h))
      }
      const askAlpha = askColumn[p] ?? 0
      if (askAlpha > 0) {
        ctx.globalAlpha = askAlpha
        ctx.fillStyle = askColor
        ctx.fillRect(px, (grid.hi - p) * h, 1, Math.ceil(h))
      }
    }
    if (!Number.isNaN(mid)) {
      ctx.globalAlpha = 1
      ctx.fillStyle = fgColor
      ctx.fillRect(px, (grid.hi + 0.5 - mid) * h, 1, 1.5)
    }
  }
  ctx.globalAlpha = 1
}

function onThemeChange(): void {
  draw()
}

onMounted(() => {
  draw()
  window.addEventListener('themechange', onThemeChange)
  const element = wrapRef.value
  if (element) {
    if (element.clientWidth > 0) wrapWidth.value = element.clientWidth
    resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0]
      if (entry && entry.contentRect.width > 0) {
        wrapWidth.value = entry.contentRect.width
      }
    })
    resizeObserver.observe(element)
  }
})

onBeforeUnmount(() => {
  resizeObserver?.disconnect()
  clearHoverSec(hoverSource.value)
  window.removeEventListener('themechange', onThemeChange)
})

watch(() => props.panel.grid, draw, { flush: 'post' })
</script>

<template>
  <section class="heatmap-panel">
    <h2 class="heatmap-title">
      <span
        ><span :style="{ color: panel.color }">{{ panel.label }}</span>
        {{ COMPARE_HEATMAP_LABELS.titleSuffix }}</span
      >
      <span class="heatmap-title-range">
        {{ COMPARE_HEATMAP_LABELS.titleRange }} {{ lo }}¢ – {{ hi }}¢
      </span>
    </h2>
    <div class="heatmap-body">
      <div class="heatmap-y-labels" aria-hidden="true">
        <span v-for="(label, index) in yLabels" :key="`${index}-${label}`">{{ label }}¢</span>
      </div>
      <div
        ref="wrapRef"
        class="heatmap-canvas-wrap"
        @pointermove="onPointerMove"
        @pointerleave="onPointerLeave"
        @click="onClick"
      >
        <canvas
          ref="canvasRef"
          class="heatmap-canvas"
          :width="panel.grid.width"
          :height="panel.grid.height"
          role="img"
          :aria-label="`${panel.label} ${COMPARE_HEATMAP_LABELS.canvasAria}`"
        />
        <div
          v-if="halfTimeSpan"
          class="heatmap-halftime"
          :style="{
            left: `${halfTimeSpan.left}%`,
            width: `${halfTimeSpan.width}%`,
            background: HALFTIME_SHADE.color,
            opacity: HALFTIME_SHADE.opacity,
          }"
        />
        <div
          v-for="goal in goalPcts"
          :key="`goal-${goal.t}`"
          class="heatmap-goal"
          :style="{ left: `${goal.pct}%` }"
        />
        <div
          class="heatmap-current"
          :style="{ left: `${currentPct}%` }"
          :hidden="!currentInside"
        />
        <div
          v-if="hoverPct != null"
          data-chart-hover
          class="heatmap-hover"
          :style="{ left: `${hoverPct}%` }"
        />
        <ChartHoverReadout
          v-if="hoverT != null && isHoverSource"
          :time-label="hoverTimeLabel"
          :items="hoverItems"
          :position-style="hoverReadoutStyle"
        />
      </div>
    </div>
    <div class="heatmap-caption">{{ COMPARE_HEATMAP_LABELS.caption }}</div>
  </section>
</template>

<style scoped>
.heatmap-panel {
  min-width: 0;
  padding: var(--space-md) var(--space-lg) var(--space-lg);
  background: var(--color-panel);
}

.heatmap-title {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--space-sm);
  margin: 0 0 var(--space-3xs);
  font-family: var(--font-family);
  font-size: var(--font-md);
  font-weight: var(--weight-semibold);
  line-height: var(--leading-snug);
  color: var(--color-text-strong);
}

.heatmap-title-range {
  flex: 0 0 auto;
  white-space: nowrap;
}

.heatmap-body {
  display: flex;
  gap: var(--space-2xs);
  min-width: 0;
}

.heatmap-y-labels {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  flex: 0 0 v-bind('COMPARE_HEATMAP.labelWidth');
  width: v-bind('COMPARE_HEATMAP.labelWidth');
  height: v-bind('`${COMPARE_HEATMAP.height}px`');
  color: var(--color-muted);
  font-family: var(--font-mono);
  font-size: var(--font-xs);
  font-variant-numeric: tabular-nums;
  text-align: right;
}

.heatmap-canvas-wrap {
  position: relative;
  flex: 1;
  min-width: 0;
  cursor: crosshair;
}

.heatmap-canvas {
  display: block;
  width: 100%;
  height: v-bind('`${COMPARE_HEATMAP.height}px`');
}

.heatmap-halftime {
  position: absolute;
  top: 0;
  bottom: 0;
  pointer-events: none;
}

.heatmap-goal {
  position: absolute;
  top: 0;
  bottom: 0;
  width: var(--hairline-width);
  background: repeating-linear-gradient(
    to bottom,
    var(--color-muted) 0 2px,
    transparent 2px 5px
  );
  pointer-events: none;
}

.heatmap-current {
  position: absolute;
  top: 0;
  bottom: 0;
  width: var(--hairline-width);
  background: var(--color-text);
  pointer-events: none;
}

.heatmap-hover {
  position: absolute;
  top: 0;
  bottom: 0;
  width: var(--hairline-width);
  background: repeating-linear-gradient(
    to bottom,
    var(--color-text) 0 4px,
    transparent 4px 7px
  );
  pointer-events: none;
}

.heatmap-caption {
  margin-top: var(--space-2xs);
  color: var(--color-muted);
  font-size: var(--font-sm);
}
</style>
