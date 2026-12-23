<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import {
  COMPARE_MIN_WINDOW_SPAN,
  COMPARE_TIMELINE_LABELS,
  HALFTIME_SHADE,
} from '../../shared/constants'
import { formatClock, getPhaseBands } from '../../shared/compare'
import { useCompareStore } from '../../stores/compare'

const store = useCompareStore()
const trackEl = ref<HTMLElement | null>(null)
const draft = ref<[number, number]>([store.windowStart, store.windowEnd])
let dragIndex: number | null = null

watch(
  () => [store.windowStart, store.windowEnd],
  ([start, end]) => {
    if (dragIndex === null) draft.value = [start, end]
  },
)

watch(
  () => store.meta?.game,
  () => {
    dragIndex = null
    draft.value = [store.windowStart, store.windowEnd]
  },
)

const minSpan = computed(() =>
  Math.min(COMPARE_MIN_WINDOW_SPAN, store.maxSec),
)

const displayWindow = computed<[number, number]>(() =>
  dragIndex === null ? [store.windowStart, store.windowEnd] : draft.value,
)

const phaseBands = computed(() =>
  store.meta ? getPhaseBands(store.meta) : [],
)

function pct(sec: number): number {
  if (store.maxSec <= 0) return 0
  return (sec / store.maxSec) * 100
}

const selectionLeft = computed(() => pct(displayWindow.value[0]))
const selectionWidth = computed(
  () => pct(displayWindow.value[1] - displayWindow.value[0]),
)
const labelText = computed(() => {
  const [start, end] = displayWindow.value
  return `${formatClock(Math.round(start), store.phases)} → ${formatClock(
    Math.round(end),
    store.phases,
  )}`
})

function secAt(clientX: number): number {
  const el = trackEl.value
  if (!el) return 0
  const rect = el.getBoundingClientRect()
  if (rect.width <= 0) return 0
  return ((clientX - rect.left) / rect.width) * store.maxSec
}

function moveHandle(index: number, sec: number): void {
  const max = store.maxSec
  const clamped = Math.round(Math.max(0, Math.min(max, sec)))
  const span = minSpan.value
  const next: [number, number] = [...draft.value]
  if (index === 1) next[1] = Math.max(clamped, next[0] + span)
  else next[0] = Math.min(clamped, next[1] - span)
  next[1] = Math.min(max, next[1])
  next[0] = Math.max(0, next[0])
  if (index === 1 && next[1] < next[0] + span) next[0] = Math.max(0, next[1] - span)
  if (index === 0 && next[0] > next[1] - span) next[1] = Math.min(max, next[0] + span)
  draft.value = next
}

function applyDraft(): void {
  const [start, end] = draft.value
  store.setWindow(start, end)
  draft.value = [store.windowStart, store.windowEnd]
}

function onPointerDown(event: PointerEvent): void {
  if (!store.meta || store.maxSec <= 0) return
  const el = trackEl.value
  if (!el) return
  const target = event.target as HTMLElement
  const handleAttr = target.dataset?.i
  const current = displayWindow.value
  const at = secAt(event.clientX)
  const index =
    handleAttr !== undefined
      ? Number(handleAttr)
      : Math.abs(at - current[1]) < Math.abs(at - current[0])
        ? 1
        : 0
  dragIndex = index
  draft.value = [store.windowStart, store.windowEnd]
  el.setPointerCapture(event.pointerId)
  moveHandle(index, at)
}

function onPointerMove(event: PointerEvent): void {
  if (dragIndex === null) return
  moveHandle(dragIndex, secAt(event.clientX))
}

function onPointerUp(event: PointerEvent): void {
  if (dragIndex === null) return
  const el = trackEl.value
  if (el?.hasPointerCapture(event.pointerId)) el.releasePointerCapture(event.pointerId)
  dragIndex = null
  applyDraft()
}

function onPointerCancel(): void {
  if (dragIndex === null) return
  dragIndex = null
  draft.value = [store.windowStart, store.windowEnd]
}

function onHandleKeydown(index: number, event: KeyboardEvent): void {
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
  event.preventDefault()
  const delta = event.key === 'ArrowLeft' ? -60 : 60
  const max = store.maxSec
  const span = minSpan.value
  const next: [number, number] = [store.windowStart, store.windowEnd]
  const moved = Math.round(Math.max(0, Math.min(max, next[index] + delta)))
  if (index === 1) next[1] = Math.max(moved, next[0] + span)
  else next[0] = Math.min(moved, next[1] - span)
  next[1] = Math.min(max, next[1])
  next[0] = Math.max(0, next[0])
  store.setWindow(next[0], next[1])
  void nextTick(() => {
    trackEl.value
      ?.querySelectorAll<HTMLElement>('.range-handle')
      [index]?.focus()
  })
}
</script>

<template>
  <div class="window-slider">
    <div class="window-label-row">
      <span>{{ COMPARE_TIMELINE_LABELS.window }}</span>
      <span class="window-label-value">{{ labelText }}</span>
    </div>
    <div
      ref="trackEl"
      class="range-track"
      :aria-label="COMPARE_TIMELINE_LABELS.windowLabel"
      @pointerdown="onPointerDown"
      @pointermove="onPointerMove"
      @pointerup="onPointerUp"
      @pointercancel="onPointerCancel"
    >
      <div class="range-base" aria-hidden="true" />
      <div class="range-phase-bands" aria-hidden="true">
        <div
          v-for="band in phaseBands"
          :key="band.key"
          class="range-phase-band"
          :class="{ 'range-phase-band-striped': band.striped }"
          :style="{
            left: `${pct(band.from)}%`,
            width: `${pct(band.to - band.from)}%`,
            backgroundColor: band.color,
          }"
          :title="band.label"
        />
      </div>
      <div
        class="range-selection"
        aria-hidden="true"
        :style="{ left: `${selectionLeft}%`, width: `${selectionWidth}%` }"
      />
      <div
        v-for="index in [0, 1]"
        :key="index"
        class="range-handle"
        role="slider"
        tabindex="0"
        :data-i="index"
        :aria-label="
          index === 0
            ? COMPARE_TIMELINE_LABELS.rangeStart
            : COMPARE_TIMELINE_LABELS.rangeEnd
        "
        :aria-valuemin="0"
        :aria-valuemax="store.maxSec"
        :aria-valuenow="Math.round(displayWindow[index])"
        :aria-valuetext="
          formatClock(Math.round(displayWindow[index]), store.phases)
        "
        :style="{ left: `${pct(displayWindow[index])}%` }"
        @keydown="onHandleKeydown(index, $event)"
      />
    </div>
  </div>
</template>

<style scoped>
.window-slider {
  min-width: 0;
}

.window-label-row {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: var(--space-xs) var(--space-md);
  color: var(--color-muted);
  font-family: var(--font-mono);
  font-size: var(--font-xs);
  font-variant-numeric: tabular-nums;
}

.window-label-value {
  font-variant-numeric: tabular-nums;
}

.range-track {
  position: relative;
  height: var(--playback-track-lane-height);
  margin-top: var(--space-2xs);
  touch-action: none;
  cursor: ew-resize;
  user-select: none;
}

.range-base,
.range-phase-bands,
.range-selection {
  position: absolute;
  top: var(--playback-band-top);
  height: var(--playback-band-height);
  border-radius: var(--radius-pill);
}

.range-base {
  left: 0;
  width: 100%;
  background: var(--timeline-track);
}

.range-phase-bands {
  left: 0;
  right: 0;
  overflow: hidden;
  pointer-events: none;
}

.range-phase-band {
  position: absolute;
  top: 0;
  height: 100%;
}

.range-phase-band-striped {
  background-image: repeating-linear-gradient(
    -45deg,
    v-bind('HALFTIME_SHADE.stripeColor') 0,
    v-bind('HALFTIME_SHADE.stripeColor') v-bind('HALFTIME_SHADE.stripeWidth'),
    transparent v-bind('HALFTIME_SHADE.stripeWidth'),
    transparent calc(v-bind('HALFTIME_SHADE.stripeWidth') + v-bind('HALFTIME_SHADE.stripeGap'))
  );
  box-shadow: inset 0 0 0 var(--border-width) var(--color-muted);
}

.range-selection {
  background: color-mix(in srgb, var(--color-text) 10%, transparent);
  box-shadow: inset 0 0 0 var(--border-width)
    color-mix(in srgb, var(--color-text) 45%, transparent);
  pointer-events: none;
}

.range-handle {
  position: absolute;
  top: calc((var(--playback-track-lane-height) - var(--playback-thumb-size)) / 2);
  transform: translateX(-50%);
  width: var(--playback-thumb-size);
  height: var(--playback-thumb-size);
  border: var(--playback-thumb-border-width) solid var(--color-bg);
  border-radius: var(--radius-pill);
  background: var(--color-text);
  cursor: ew-resize;
  z-index: 2;
}

.range-handle:focus-visible {
  outline: var(--focus-outline-width) solid var(--color-text);
  outline-offset: var(--focus-outline-offset);
}
</style>
