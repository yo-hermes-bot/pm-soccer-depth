<script setup lang="ts">
import { computed, ref } from 'vue'
import { COMPARE_TIMELINE_LABELS } from '../../shared/constants'
import { clamp, formatClock, getCompareEvents, getPhaseBands, getScoreStretches } from '../../shared/compare'
import { useCompareStore } from '../../stores/compare'

const store = useCompareStore()
const scrubberEl = ref<HTMLElement | null>(null)
let dragging = false

const visibleBands = computed(() => {
  const meta = store.meta
  const start = store.windowStart
  const end = store.windowEnd
  const span = end - start
  if (!meta || span <= 0) return []
  return getPhaseBands(meta).flatMap((band) => {
    if (band.to <= start || band.from >= end) return []
    const from = Math.max(band.from, start)
    const to = Math.min(band.to, end)
    const left = ((from - start) / span) * 100
    const width = ((to - from) / span) * 100
    if (width <= 0) return []
    return [{ ...band, left, width, showLabel: width > 5 }]
  })
})

const visibleStretches = computed(() => {
  const meta = store.meta
  const start = store.windowStart
  const end = store.windowEnd
  const span = end - start
  if (!meta || span <= 0) return []
  return getScoreStretches(meta).flatMap((stretch) => {
    if (stretch.to <= start || stretch.from >= end) return []
    const from = Math.max(stretch.from, start)
    const to = Math.min(stretch.to, end)
    const left = ((from - start) / span) * 100
    const width = ((to - from) / span) * 100
    if (width <= 0) return []
    return [{ ...stretch, left, width, showLabel: width > 3 }]
  })
})

const eventMarkers = computed(() => {
  const meta = store.meta
  const start = store.windowStart
  const end = store.windowEnd
  const span = end - start
  if (!meta || span <= 0) return []
  return getCompareEvents(meta, store.minorEvents).flatMap((item) => {
    if (item.icon === '•') return []
    const t = item.event.t_sec
    if (t < start || t > end) return []
    return [
      {
        key: `${item.index}-${item.event.type}`,
        left: ((t - start) / span) * 100,
        icon: item.icon,
        title: `${item.label} ${formatClock(Math.round(t), store.phases)}`,
      },
    ]
  })
})

const currentPct = computed(() => {
  const span = store.windowEnd - store.windowStart
  if (span <= 0) return 0
  return clamp(((store.currentSec - store.windowStart) / span) * 100, 0, 100)
})

function seekAt(clientX: number): void {
  const el = scrubberEl.value
  if (!el) return
  const rect = el.getBoundingClientRect()
  if (rect.width <= 0) return
  const ratio = clamp((clientX - rect.left) / rect.width, 0, 1)
  store.seek(store.windowStart + ratio * (store.windowEnd - store.windowStart))
}

function onPointerDown(event: PointerEvent): void {
  if (!store.meta || store.windowEnd <= store.windowStart) return
  const el = scrubberEl.value
  if (!el) return
  dragging = true
  el.setPointerCapture(event.pointerId)
  el.focus({ preventScroll: true })
  seekAt(event.clientX)
}

function onPointerMove(event: PointerEvent): void {
  if (!dragging) return
  seekAt(event.clientX)
}

function onPointerUp(event: PointerEvent): void {
  if (!dragging) return
  dragging = false
  const el = scrubberEl.value
  if (el?.hasPointerCapture(event.pointerId)) el.releasePointerCapture(event.pointerId)
}

function onPointerCancel(): void {
  dragging = false
}

function onKeydown(event: KeyboardEvent): void {
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
  event.preventDefault()
  const delta = event.key === 'ArrowLeft' ? -1 : 1
  store.seek(Math.round(store.currentSec) + delta * (event.shiftKey ? 60 : 1))
}
</script>

<template>
  <div
    ref="scrubberEl"
    class="scrubber"
    role="slider"
    tabindex="0"
    :aria-label="COMPARE_TIMELINE_LABELS.scrubberAria"
    :aria-valuemin="store.windowStart"
    :aria-valuemax="store.windowEnd"
    :aria-valuenow="Math.round(store.currentSec)"
    :aria-valuetext="store.clockText"
    @pointerdown="onPointerDown"
    @pointermove="onPointerMove"
    @pointerup="onPointerUp"
    @pointercancel="onPointerCancel"
    @keydown="onKeydown"
  >
    <div class="scrubber-bubble" :style="{ left: `${currentPct}%` }">
      {{ store.clockText }}
    </div>
    <div class="scrubber-track" />
    <div class="scrubber-fill" :style="{ width: `${currentPct}%` }" />

    <span
      v-for="marker in eventMarkers"
      :key="marker.key"
      class="event-marker"
      :style="{ left: `${marker.left}%` }"
      :title="marker.title"
      >{{ marker.icon }}</span
    >

    <div
      v-for="band in visibleBands"
      :key="band.key"
      class="phase-band"
      :style="{ left: `${band.left}%`, width: `${band.width}%` }"
      :title="band.label"
    >
      <div class="phase-band-bar" :style="{ backgroundColor: band.color }" />
      <div class="phase-band-label">{{ band.showLabel ? band.label : '' }}</div>
    </div>

    <div
      v-for="stretch in visibleStretches"
      :key="stretch.key"
      class="score-stretch"
      :style="{
        left: `${stretch.left}%`,
        width: `${stretch.width}%`,
        backgroundColor: stretch.color,
      }"
      :title="`Score ${stretch.label}`"
    >
      {{ stretch.showLabel ? stretch.label : '' }}
    </div>

    <div class="scrubber-knob" :style="{ left: `${currentPct}%` }" />
  </div>
</template>

<style scoped>
.scrubber {
  position: relative;
  height: 76px;
  margin-top: var(--space-2xs);
  font-family: var(--font-mono);
  font-variant-numeric: tabular-nums;
  cursor: pointer;
  outline: none;
  touch-action: none;
  user-select: none;
}

.scrubber:focus-visible {
  outline: var(--focus-outline-width) solid var(--color-accent);
  outline-offset: var(--focus-outline-offset);
  border-radius: var(--radius-sm);
}

.scrubber > * {
  pointer-events: none;
}

.scrubber-bubble {
  position: absolute;
  top: 0;
  transform: translateX(-50%);
  padding: 0 var(--space-xs);
  border: var(--border-width) solid transparent;
  border-radius: var(--radius-sm);
  background: var(--timeline-fill);
  color: var(--color-on-accent);
  font-family: var(--font-mono);
  font-size: var(--font-xs);
  line-height: var(--leading-normal);
  white-space: nowrap;
}

.scrubber-track,
.scrubber-fill {
  position: absolute;
  top: 28px;
  height: 8px;
  border-radius: var(--radius-pill);
}

.scrubber-track {
  width: 100%;
  background: var(--timeline-track);
}

.scrubber-fill {
  left: 0;
  background: var(--timeline-fill);
}

.event-marker {
  position: absolute;
  top: 17px;
  transform: translateX(-50%);
  font-size: var(--font-xs);
  line-height: 1;
  white-space: nowrap;
}

.phase-band {
  position: absolute;
  top: 41px;
  padding: 0 var(--space-3xs);
}

.phase-band-bar {
  height: 5px;
  border-radius: var(--radius-pill);
}

.phase-band-label {
  overflow: hidden;
  color: var(--color-muted);
  font-family: var(--font-mono);
  font-size: var(--font-xs);
  line-height: var(--leading-snug);
  text-align: center;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.score-stretch {
  position: absolute;
  top: 58px;
  height: 15px;
  overflow: hidden;
  border-right: var(--border-width) solid var(--color-hairline);
  border-radius: var(--radius-xs);
  color: var(--color-score-text);
  font-family: var(--font-mono);
  font-size: var(--font-xs);
  line-height: 15px;
  text-align: center;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.scrubber-knob {
  position: absolute;
  top: 25px;
  width: 14px;
  height: 14px;
  margin-left: -7px;
  border: 2px solid var(--color-accent);
  border-radius: var(--radius-pill);
  background: var(--color-text-strong);
}
</style>
