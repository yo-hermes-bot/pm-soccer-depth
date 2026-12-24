<script setup lang="ts">
import { computed } from 'vue'
import { HALFTIME_SHADE, TIMELINE_SLIDER } from './constants'
import {
  clampTimelineValue,
  clipTimelineSegments,
  positionTimelineMarkers,
  timelinePct,
  type TimelineClippedSegment,
  type TimelineMarker,
  type TimelinePhaseBand,
  type TimelinePhaseMarker,
  type TimelinePositionedMarker,
  type TimelineScoreStretch,
} from './timeline'

const props = withDefaults(
  defineProps<{
    value: number
    min: number
    max: number
    step?: number
    disabled?: boolean
    clockText: string
    ariaLabel: string
    ariaValueText?: string
    phaseBands?: TimelinePhaseBand[]
    markers?: TimelineMarker[]
    phaseMarkers?: TimelinePhaseMarker[]
    bandLabels?: boolean
    scoreStretches?: TimelineScoreStretch[]
  }>(),
  {
    step: 1,
    disabled: false,
    ariaValueText: '',
    phaseBands: () => [],
    markers: () => [],
    phaseMarkers: () => [],
    bandLabels: false,
    scoreStretches: () => [],
  },
)

const emit = defineEmits<{
  input: [value: number]
  'seek-end': [value: number]
  'scrub-start': []
  'marker-click': [marker: TimelineMarker]
  'phase-seek': [second: number]
}>()

const playheadPct = computed(() => timelinePct(props.value, props.min, props.max))
const bubbleStyle = computed(() => {
  const pct = playheadPct.value
  const transform = pct < 8 ? 'translateX(0)' : pct > 92 ? 'translateX(-100%)' : 'translateX(-50%)'
  return { left: `${pct}%`, transform }
})
const clippedBands = computed(() => clipTimelineSegments(props.phaseBands, props.min, props.max))
const clippedStretches = computed(() =>
  clipTimelineSegments(props.scoreStretches, props.min, props.max),
)
const visibleMarkers = computed(() => positionTimelineMarkers(props.markers, props.min, props.max))
const visiblePhaseMarkers = computed(() =>
  positionTimelineMarkers(props.phaseMarkers, props.min, props.max),
)

function markerStyle(entry: TimelinePositionedMarker<TimelineMarker>): Record<string, string> {
  const style: Record<string, string> = { left: `${entry.leftPct}%` }
  if (entry.item.color && entry.item.shape !== 'icon') {
    style.backgroundColor = entry.item.color
  }
  return style
}

function showScoreLabel(segment: TimelineClippedSegment<TimelineScoreStretch>): boolean {
  if (segment.item.showLabel !== undefined) return segment.item.showLabel
  return segment.widthPct > TIMELINE_SLIDER.scoreMinWidthPct
}

function onPointerDown(): void {
  if (props.disabled) return
  emit('scrub-start')
}

function onRangeInput(event: Event): void {
  const target = event.target as HTMLInputElement | null
  if (!target) return
  const value = Number(target.value)
  if (!Number.isFinite(value)) return
  emit('input', clampTimelineValue(value, props.min, props.max))
}

function onRangeChange(event: Event): void {
  const target = event.target as HTMLInputElement | null
  if (!target) return
  const value = Number(target.value)
  if (!Number.isFinite(value)) return
  emit('seek-end', clampTimelineValue(value, props.min, props.max))
}

function onKeydown(event: KeyboardEvent): void {
  if (!event.shiftKey) return
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
  event.preventDefault()
  if (props.disabled) return
  const delta =
    event.key === 'ArrowLeft'
      ? -TIMELINE_SLIDER.shiftStepSeconds
      : TIMELINE_SLIDER.shiftStepSeconds
  const base = Number.isFinite(props.value) ? Math.round(props.value) : props.min
  emit('input', clampTimelineValue(base + delta, props.min, props.max))
}

function onMarkerClick(marker: TimelineMarker, event: MouseEvent): void {
  if (!marker.interactive) return
  if (event.detail > 0 && event.currentTarget instanceof HTMLElement) {
    event.currentTarget.blur()
  }
  emit('marker-click', marker)
}

function onPhaseMarkerClick(marker: TimelinePhaseMarker, event: MouseEvent): void {
  if (event.detail > 0 && event.currentTarget instanceof HTMLElement) {
    event.currentTarget.blur()
  }
  emit('phase-seek', clampTimelineValue(marker.tSec, props.min, props.max))
}
</script>

<template>
  <div class="timeline-slider">
    <div class="bubble-lane" aria-hidden="true">
      <span class="clock-bubble" :style="bubbleStyle">{{ clockText }}</span>
    </div>

    <div class="marker-lane">
      <template v-for="entry in visibleMarkers" :key="entry.key">
        <button
          v-if="entry.item.interactive"
          type="button"
          class="event-marker"
          :class="[`marker-${entry.item.shape}`, { active: entry.item.active }]"
          :style="markerStyle(entry)"
          :title="entry.item.title"
          :aria-label="entry.item.ariaLabel ?? entry.item.title"
          :aria-pressed="entry.item.active ? 'true' : 'false'"
          @click="onMarkerClick(entry.item, $event)"
        >
          <template v-if="entry.item.shape === 'icon'">{{ entry.item.icon }}</template>
        </button>
        <span
          v-else
          class="event-marker"
          :class="[`marker-${entry.item.shape}`, { active: entry.item.active }]"
          :style="markerStyle(entry)"
          :title="entry.item.title"
        >
          <template v-if="entry.item.shape === 'icon'">{{ entry.item.icon }}</template>
        </span>
      </template>
    </div>

    <div class="track-lane">
      <div class="phase-bands" aria-hidden="true">
        <div
          v-for="segment in clippedBands"
          :key="segment.key"
          class="phase-band"
          :class="[`phase-band-${segment.item.key}`, { 'phase-band-striped': segment.item.striped }]"
          :style="{
            left: `${segment.leftPct}%`,
            width: `${segment.widthPct}%`,
            backgroundColor: segment.item.color,
          }"
          :title="segment.item.label"
        />
      </div>
      <input
        class="slider-input"
        type="range"
        :min="min"
        :max="max"
        :step="step"
        :value="value"
        :disabled="disabled"
        :aria-label="ariaLabel"
        :aria-valuetext="ariaValueText || clockText"
        @pointerdown="onPointerDown"
        @input="onRangeInput"
        @change="onRangeChange"
        @keydown="onKeydown"
      />
    </div>

    <div class="phase-label-lane">
      <button
        v-for="entry in visiblePhaseMarkers"
        :key="entry.key"
        type="button"
        class="phase-marker"
        :style="{ left: `${entry.leftPct}%` }"
        :title="`Seek to ${entry.item.label}`"
        :aria-label="`Seek to ${entry.item.label}`"
        @click="onPhaseMarkerClick(entry.item, $event)"
      >
        {{ entry.item.short }}
      </button>
    </div>

    <div v-if="bandLabels && clippedBands.length" class="band-label-lane" aria-hidden="true">
      <span
        v-for="segment in clippedBands"
        :key="segment.key"
        class="band-label"
        :style="{ left: `${segment.leftPct}%`, width: `${segment.widthPct}%` }"
        :title="segment.item.label"
      >
        {{ segment.widthPct > TIMELINE_SLIDER.bandLabelMinWidthPct ? segment.item.label : '' }}
      </span>
    </div>

    <div v-if="clippedStretches.length" class="score-lane">
      <div
        v-for="stretch in clippedStretches"
        :key="stretch.key"
        class="score-stretch"
        :style="{
          left: `${stretch.leftPct}%`,
          width: `${stretch.widthPct}%`,
          backgroundColor: stretch.item.color,
        }"
        :title="`Score ${stretch.item.label}`"
      >
        {{ showScoreLabel(stretch) ? stretch.item.label : '' }}
      </div>
    </div>
  </div>
</template>

<style scoped>
.timeline-slider {
  position: relative;
  display: flex;
  flex-direction: column;
  width: 100%;
  min-width: 0;
  font-variant-numeric: tabular-nums;
}

.bubble-lane {
  position: relative;
  height: var(--timeline-slider-bubble-lane-height);
}

.clock-bubble {
  position: absolute;
  top: 0;
  padding: 0 var(--space-xs);
  border: var(--border-width) solid transparent;
  border-radius: var(--radius-sm);
  background: var(--timeline-fill);
  color: var(--color-on-accent);
  font-family: var(--font-mono);
  font-size: var(--font-xs);
  line-height: var(--leading-normal);
  white-space: nowrap;
  pointer-events: none;
}

.marker-lane {
  position: relative;
  height: var(--playback-marker-lane-height);
}

.event-marker {
  position: absolute;
  top: 0;
  transform: translateX(-50%);
  margin: 0;
  padding: 0;
  border: none;
  background: transparent;
  color: inherit;
  font: inherit;
  cursor: pointer;
}

.event-marker:not(button) {
  cursor: default;
}

.event-marker.marker-goal {
  top: var(--playback-goal-top);
  width: var(--playback-goal-size);
  height: var(--playback-goal-size);
  border-radius: var(--radius-pill);
  background: var(--marker-goal);
}

.event-marker.marker-card {
  width: var(--playback-card-width);
  height: var(--playback-card-height);
  border-radius: var(--playback-marker-radius);
  background: var(--marker-yellow);
}

.event-marker.marker-icon {
  font-family: var(--font-mono);
  font-size: var(--font-xs);
  line-height: 1;
  white-space: nowrap;
}

button.event-marker:hover,
button.event-marker:focus-visible {
  outline: var(--focus-outline-width) solid var(--color-text);
  outline-offset: var(--space-3xs);
}

.event-marker.active {
  outline: var(--focus-outline-width) solid var(--color-text);
  outline-offset: var(--focus-outline-offset);
}

.track-lane {
  position: relative;
  height: var(--playback-track-lane-height);
}

.phase-bands {
  position: absolute;
  inset: 0;
  border-radius: var(--radius-sm);
  overflow: hidden;
}

.phase-band {
  position: absolute;
  top: var(--playback-band-top);
  height: var(--playback-band-height);
}

.phase-band-striped {
  background-image: repeating-linear-gradient(
    -45deg,
    v-bind('HALFTIME_SHADE.stripeColor') 0,
    v-bind('HALFTIME_SHADE.stripeColor') v-bind('HALFTIME_SHADE.stripeWidth'),
    transparent v-bind('HALFTIME_SHADE.stripeWidth'),
    transparent calc(v-bind('HALFTIME_SHADE.stripeWidth') + v-bind('HALFTIME_SHADE.stripeGap'))
  );
  box-shadow: inset 0 0 0 var(--border-width) var(--color-muted);
}

.slider-input {
  position: relative;
  z-index: 2;
  display: block;
  width: 100%;
  height: var(--playback-track-lane-height);
  margin: 0;
  padding: 0;
  background: transparent;
  cursor: pointer;
  -webkit-appearance: none;
  appearance: none;
}

.slider-input:disabled {
  cursor: not-allowed;
  opacity: var(--disabled-opacity);
}

.slider-input::-webkit-slider-runnable-track {
  height: var(--playback-band-height);
  background: transparent;
}

.slider-input::-moz-range-track {
  height: var(--playback-band-height);
  background: transparent;
}

.slider-input::-webkit-slider-thumb {
  width: var(--playback-thumb-size);
  height: var(--playback-thumb-size);
  margin-top: calc(
    (var(--playback-band-height) - var(--playback-thumb-size)) / 2
  );
  border: var(--playback-thumb-border-width) solid var(--color-bg);
  border-radius: var(--radius-pill);
  background: var(--color-text);
  -webkit-appearance: none;
  appearance: none;
  cursor: grab;
}

.slider-input::-moz-range-thumb {
  width: var(--playback-thumb-size);
  height: var(--playback-thumb-size);
  border: var(--playback-thumb-border-width) solid var(--color-bg);
  border-radius: var(--radius-pill);
  background: var(--color-text);
  cursor: grab;
}

.slider-input:focus-visible {
  outline: var(--focus-outline-width) solid var(--color-accent);
  outline-offset: var(--focus-outline-offset);
  border-radius: var(--radius-sm);
}

.phase-label-lane {
  position: relative;
  height: var(--playback-phase-label-lane-height);
}

.phase-marker {
  position: absolute;
  top: 0;
  transform: translateX(-50%);
  padding: var(--playback-phase-padding);
  border: none;
  background: transparent;
  color: var(--color-muted);
  font-family: var(--font-mono);
  font-size: var(--font-xs);
  line-height: var(--leading-tight);
  letter-spacing: var(--tracking-normal);
  cursor: pointer;
}

.phase-marker:hover {
  color: var(--color-text);
}

.band-label-lane {
  position: relative;
  height: var(--timeline-slider-band-label-lane-height);
}

.band-label {
  position: absolute;
  top: 0;
  padding: 0 var(--space-3xs);
  overflow: hidden;
  color: var(--color-muted);
  font-family: var(--font-mono);
  font-size: var(--font-xs);
  line-height: var(--leading-snug);
  text-align: center;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.score-lane {
  position: relative;
  height: var(--timeline-slider-score-lane-height);
}

.score-stretch {
  position: absolute;
  top: 0;
  height: var(--timeline-slider-score-lane-height);
  overflow: hidden;
  border-right: var(--border-width) solid var(--color-hairline);
  border-radius: var(--radius-xs);
  color: var(--color-score-text);
  font-family: var(--font-mono);
  font-size: var(--font-xs);
  line-height: var(--timeline-slider-score-lane-height);
  text-align: center;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
