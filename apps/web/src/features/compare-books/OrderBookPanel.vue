<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { scaleLinear } from 'd3-scale'
import { area, curveStepAfter, line } from 'd3-shape'
import {
  buildCompareLadder,
  cumulativeForUnit,
  formatCents,
  formatDepthValue,
  formatPriceTick,
  formatShares,
  formatUsd,
  type CompareBookLevel,
  type CompareBookSide,
  type CompareBookVenueData,
} from '../../charts/compareBook'
import {
  COMPARE_BOOKS,
  COMPARE_BOOKS_LABELS,
  type CompareDepthUnit,
} from '../../shared/constants'

const props = defineProps<{
  panel: CompareBookVenueData
  domain: [number, number]
  showLadder: boolean
  depthUnit: CompareDepthUnit
  hasRef: boolean
}>()

const containerRef = ref<HTMLElement | null>(null)
const containerWidth = ref(500)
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

const width = computed(() => Math.max(120, containerWidth.value))
const height = COMPARE_BOOKS.chartHeight
const margin = COMPARE_BOOKS.margin
const plotBottom = height - margin.bottom

function withinDomain(levels: CompareBookLevel[]): CompareBookLevel[] {
  const [lo, hi] = props.domain
  return levels.filter((level) => level.price >= lo && level.price <= hi)
}

const currentSides = computed(() => ({
  bid: props.panel.bid,
  ask: props.panel.ask,
}))

const refSides = computed(() => ({
  bid: props.panel.refBid,
  ask: props.panel.refAsk,
}))

function cum(level: CompareBookLevel): number {
  return cumulativeForUnit(level, props.depthUnit)
}

const yMax = computed(() => {
  let max = 0
  for (const side of ['bid', 'ask'] as const) {
    for (const level of withinDomain(currentSides.value[side])) {
      if (cum(level) > max) max = cum(level)
    }
    for (const level of withinDomain(refSides.value[side])) {
      if (cum(level) > max) max = cum(level)
    }
  }
  return Math.max(1, max) * COMPARE_BOOKS.yMaxPadding
})

const xScale = computed(() =>
  scaleLinear()
    .domain(props.domain)
    .range([margin.left, width.value - margin.right]),
)

const yScale = computed(() =>
  scaleLinear()
    .domain([0, yMax.value])
    .range([plotBottom, margin.top]),
)

const xTicks = computed(() => xScale.value.ticks(6))
const yTicks = computed(() => yScale.value.ticks(5))

function buildAreaPath(levels: CompareBookLevel[], side: CompareBookSide): string {
  const pts = withinDomain(levels)
  if (pts.length === 0) return ''
  const points = pts.slice()
  if (pts.length < levels.length) {
    const edge = side === 'bid' ? props.domain[0] : props.domain[1]
    const last = pts[pts.length - 1]
    points.push({
      price: edge,
      shares: 0,
      cumulative: last.cumulative,
      usd: 0,
      cumulativeUsd: last.cumulativeUsd,
    })
  }
  const xs = xScale.value
  const ys = yScale.value
  return (
    area<CompareBookLevel>()
      .x((level) => xs(level.price))
      .y0(plotBottom)
      .y1((level) => ys(cum(level)))
      .curve(curveStepAfter)(points) ?? ''
  )
}

function buildRefPath(levels: CompareBookLevel[]): string {
  const pts = withinDomain(levels)
  if (pts.length === 0) return ''
  const xs = xScale.value
  const ys = yScale.value
  return (
    line<CompareBookLevel>()
      .x((level) => xs(level.price))
      .y((level) => ys(cum(level)))
      .curve(curveStepAfter)(pts) ?? ''
  )
}

const paths = computed(() => {
  const c = currentSides.value
  const r = refSides.value
  return {
    bidArea: buildAreaPath(c.bid, 'bid'),
    askArea: buildAreaPath(c.ask, 'ask'),
    bidRef: props.hasRef ? buildRefPath(r.bid) : '',
    askRef: props.hasRef ? buildRefPath(r.ask) : '',
  }
})

const ladder = computed(() =>
  buildCompareLadder(props.panel.bid, props.panel.ask, props.depthUnit),
)

const caption = computed(() => {
  const base =
    props.depthUnit === 'usd'
      ? COMPARE_BOOKS_LABELS.depthCaptionUsd
      : COMPARE_BOOKS_LABELS.depthCaption
  return props.hasRef ? `${base} · ${COMPARE_BOOKS_LABELS.refCaption}` : base
})
</script>

<template>
  <section class="book-panel">
    <div class="book-head">
      <h2 class="book-title">{{ panel.label }} order book</h2>
      <span class="book-caption">{{ caption }}</span>
    </div>

    <div ref="containerRef" class="depth-body">
      <svg
        class="depth-svg"
        :width="width"
        :height="height"
        role="img"
        :aria-label="`${panel.label} cumulative depth`"
      >
        <g class="grid">
          <line
            v-for="tick in yTicks"
            :key="`yg-${tick}`"
            :x1="margin.left"
            :x2="width - margin.right"
            :y1="yScale(tick)"
            :y2="yScale(tick)"
            class="grid-line"
          />
        </g>

        <path
          v-if="paths.bidArea"
          :d="paths.bidArea"
          class="area-bid"
          :fill-opacity="COMPARE_BOOKS.areaFillOpacity"
        />
        <path
          v-if="paths.askArea"
          :d="paths.askArea"
          class="area-ask"
          :fill-opacity="COMPARE_BOOKS.areaFillOpacity"
        />
        <path
          v-if="paths.bidRef"
          :d="paths.bidRef"
          class="ref-line"
          :stroke-dasharray="COMPARE_BOOKS.refDash"
        />
        <path
          v-if="paths.askRef"
          :d="paths.askRef"
          class="ref-line"
          :stroke-dasharray="COMPARE_BOOKS.refDash"
        />

        <g class="axis">
          <line
            :x1="margin.left"
            :x2="width - margin.right"
            :y1="plotBottom"
            :y2="plotBottom"
            class="axis-line"
          />
          <line
            :x1="margin.left"
            :x2="margin.left"
            :y1="margin.top"
            :y2="plotBottom"
            class="axis-line"
          />
          <g v-for="tick in xTicks" :key="`xt-${tick}`">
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
              text-anchor="middle"
            >
              {{ formatPriceTick(tick) }}
            </text>
          </g>
          <g v-for="tick in yTicks" :key="`yt-${tick}`">
            <line
              :x1="margin.left - 4"
              :x2="margin.left"
              :y1="yScale(tick)"
              :y2="yScale(tick)"
              class="axis-line"
            />
            <text
              :x="margin.left - 6"
              :y="yScale(tick)"
              dy="0.32em"
              text-anchor="end"
            >
              {{ formatDepthValue(tick, depthUnit, true) }}
            </text>
          </g>
        </g>
      </svg>
    </div>

    <div v-if="showLadder" class="ladder">
      <div class="ladder-row ladder-head">
        <span>{{ COMPARE_BOOKS_LABELS.priceColumn }}</span>
        <span>{{ COMPARE_BOOKS_LABELS.sharesColumn }}</span>
        <span>{{ COMPARE_BOOKS_LABELS.totalColumn }}</span>
        <span>{{ COMPARE_BOOKS_LABELS.usdColumn }}</span>
        <span>{{ COMPARE_BOOKS_LABELS.cumulativeUsdColumn }}</span>
      </div>

      <div class="ladder-side ladder-asks">
        <div v-for="level in ladder.asks" :key="`ask-${level.price}`" class="ladder-row">
          <i
            class="intensity intensity-ask"
            :style="{ width: `${Math.min(100, (cum(level) / ladder.maxCumulative) * 100)}%` }"
          />
          <span class="price-ask">{{ formatCents(level.price) }}</span>
          <span>{{ formatShares(level.shares) }}</span>
          <span>{{ formatShares(level.cumulative) }}</span>
          <span>{{ formatUsd(level.usd) }}</span>
          <span>{{ formatUsd(level.cumulativeUsd) }}</span>
        </div>
      </div>

      <div class="ladder-mid">
        {{
          panel.mid == null
            ? COMPARE_BOOKS_LABELS.noBook
            : `${formatCents(panel.mid)} ${COMPARE_BOOKS_LABELS.midSuffix}`
        }}
      </div>

      <div class="ladder-side ladder-bids">
        <div v-for="level in ladder.bids" :key="`bid-${level.price}`" class="ladder-row">
          <i
            class="intensity intensity-bid"
            :style="{ width: `${Math.min(100, (cum(level) / ladder.maxCumulative) * 100)}%` }"
          />
          <span class="price-bid">{{ formatCents(level.price) }}</span>
          <span>{{ formatShares(level.shares) }}</span>
          <span>{{ formatShares(level.cumulative) }}</span>
          <span>{{ formatUsd(level.usd) }}</span>
          <span>{{ formatUsd(level.cumulativeUsd) }}</span>
        </div>
      </div>
    </div>

    <div
      class="pct-bar"
      :style="{
        background: `linear-gradient(90deg, color-mix(in srgb, var(--color-bid) 30%, transparent) ${ladder.bidPct}%, color-mix(in srgb, var(--color-ask) 30%, transparent) ${ladder.bidPct}%)`,
      }"
    >
      <span>{{ COMPARE_BOOKS_LABELS.bidPctPrefix }} {{ ladder.bidPct }}%</span>
      <span>{{ COMPARE_BOOKS_LABELS.askPctPrefix }} {{ 100 - ladder.bidPct }}%</span>
    </div>
  </section>
</template>

<style scoped>
.book-panel {
  min-width: 0;
  padding: var(--space-md) var(--space-lg);
  border: none;
  border-radius: 0;
  background: var(--color-panel);
}

.book-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--space-2xs);
  margin: 0 0 var(--space-2xs);
}

.book-title {
  margin: 0;
  font-family: var(--font-family);
  font-size: var(--font-md);
  font-weight: var(--weight-semibold);
  line-height: var(--leading-snug);
  color: var(--color-text-strong);
}

.book-caption {
  font-family: var(--font-mono);
  font-size: var(--font-xs);
  font-variant-numeric: tabular-nums;
  color: var(--color-muted);
  text-align: right;
}

.depth-body {
  min-width: 0;
  overflow: hidden;
}

.depth-svg {
  display: block;
  max-width: 100%;
}

.depth-svg text {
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

.area-bid {
  fill: var(--color-bid);
  stroke: var(--color-bid);
  stroke-width: 1;
}

.area-ask {
  fill: var(--color-ask);
  stroke: var(--color-ask);
  stroke-width: 1;
}

.ref-line {
  fill: none;
  stroke: var(--color-text);
  stroke-width: 1;
}

.ladder {
  font-family: var(--font-mono);
  font-size: var(--font-xs);
  font-variant-numeric: tabular-nums;
}

.ladder-row {
  position: relative;
  display: grid;
  grid-template-columns: minmax(0, 1fr) repeat(4, minmax(3.25rem, 4.375rem));
  height: 18px;
  line-height: 18px;
  padding: 0 var(--space-3xs);
  white-space: nowrap;
}

.ladder-row span:not(:first-of-type) {
  text-align: right;
}

.ladder-row span:first-of-type {
  position: relative;
  z-index: 1;
}

.ladder-head {
  color: var(--color-muted);
}

.ladder-side {
  display: flex;
  flex-direction: column;
}

.ladder-asks {
  height: 167px;
  justify-content: flex-end;
}

.ladder-bids {
  height: 167px;
}

.intensity {
  position: absolute;
  top: 1px;
  right: 0;
  bottom: 1px;
  opacity: 0.18;
}

.intensity-ask {
  background: var(--color-ask);
}

.intensity-bid {
  background: var(--color-bid);
}

.price-ask {
  color: var(--color-ask);
}

.price-bid {
  color: var(--color-bid);
}

.ladder-mid {
  padding: var(--space-3xs) var(--space-2xs);
  color: var(--color-text-strong);
  font-size: var(--font-lg);
  font-weight: var(--weight-bold);
}

.pct-bar {
  display: flex;
  justify-content: space-between;
  margin-top: var(--space-2xs);
  padding: var(--space-3xs) var(--space-2xs);
  border-radius: var(--radius-sm);
  color: var(--color-text);
  font-family: var(--font-mono);
  font-size: var(--font-xs);
}
</style>
