<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, watch } from 'vue'
import {
  DRILL_COLORS,
  HALFTIME_SHADE,
  LABELS,
  PLAYBACK_COLORS,
  SLIDER_STEP,
  SPEEDS,
} from '../../shared/constants'
import type { MatchEvent } from '../../shared/types'
import { useGameStore } from '../../stores/game'
import { matchEventKey, useFiltersStore } from '../../stores/filters'
import { usePlaybackStore } from '../../stores/playback'
import { getPhaseTimes, matchClockAt } from './clock'
import OutcomeToggle from '../outcome-toggle/OutcomeToggle.vue'

const gameStore = useGameStore()
const playback = usePlaybackStore()
const filters = useFiltersStore()

const meta = computed(() => gameStore.meta)
const phases = computed(() => getPhaseTimes(meta.value))

watch(
  () => gameStore.meta?.game ?? null,
  () => {
    playback.reset(gameStore.meta?.n_seconds ?? 0)
  },
  { immediate: true },
)

const clock = computed(() => {
  if (!meta.value || playback.duration <= 0) {
    return { primary: '—', period: '' }
  }
  return matchClockAt(playback.currentSec, phases.value)
})

interface PhaseBand {
  key: string
  label: string
  leftPct: number
  widthPct: number
  color: string
}

const bands = computed<PhaseBand[]>(() => {
  if (!meta.value || playback.duration <= 0) return []
  const start = playback.rangeStart
  const end = playback.rangeEnd
  const span = end - start
  if (span <= 0) return []

  const p = phases.value
  const raw: Array<{ key: string; label: string; from: number | null; to: number | null; color: string }> = [
    { key: 'pre', label: 'Pre-match', from: start, to: p.firstHalfStart, color: PLAYBACK_COLORS.bandPre },
    {
      key: 'first_half',
      label: 'First half',
      from: p.firstHalfStart,
      to: p.firstHalfEnd ?? p.secondHalfStart,
      color: PLAYBACK_COLORS.bandFirstHalf,
    },
    {
      key: 'half_time',
      label: 'Half-time',
      from: p.firstHalfEnd,
      to: p.secondHalfStart,
      color: PLAYBACK_COLORS.bandHalfTime,
    },
    {
      key: 'second_half',
      label: 'Second half',
      from: p.secondHalfStart,
      to: p.secondHalfEnd,
      color: PLAYBACK_COLORS.bandSecondHalf,
    },
    { key: 'post', label: 'Post-match', from: p.secondHalfEnd, to: end, color: PLAYBACK_COLORS.bandPost },
  ]

  return raw.flatMap((segment) => {
    if (segment.from === null || segment.to === null) return []
    const from = Math.max(start, Math.min(end, segment.from))
    const to = Math.max(start, Math.min(end, segment.to))
    if (to <= from) return []
    return [
      {
        key: segment.key,
        label: segment.label,
        leftPct: ((from - start) / span) * 100,
        widthPct: ((to - from) / span) * 100,
        color: segment.color,
      },
    ]
  })
})

function positionPct(tSec: number): number {
  const start = playback.rangeStart
  const span = playback.rangeEnd - start
  if (span <= 0) return 0
  return Math.max(0, Math.min(100, ((tSec - start) / span) * 100))
}

function isMarkerEvent(event: MatchEvent): boolean {
  return event.type === 'GOAL' || event.type.includes('CARD')
}

function markerColor(event: MatchEvent): string {
  if (event.type === 'GOAL') return PLAYBACK_COLORS.goalMarker
  if (event.type.includes('RED')) return PLAYBACK_COLORS.redCardMarker
  return PLAYBACK_COLORS.yellowCardMarker
}

interface SliderMarker {
  key: string
  event: MatchEvent
  tSec: number
  leftPct: number
  color: string
  shape: 'goal' | 'card'
  title: string
  active: boolean
}

const markers = computed<SliderMarker[]>(() => {
  if (!meta.value || playback.duration <= 0) return []
  const start = playback.rangeStart
  const end = playback.rangeEnd
  return meta.value.events
    .filter((event) => isMarkerEvent(event) && event.t_sec >= start && event.t_sec <= end)
    .map((event, index) => {
      const minute = event.minute > 0 ? `${event.minute}' ` : ''
      const team = event.team_name ? ` — ${event.team_name}` : ''
      const active = filters.drilledKey === matchEventKey(event)
      return {
        key: `${event.type}-${event.t_sec}-${index}`,
        event,
        tSec: event.t_sec,
        leftPct: positionPct(event.t_sec),
        color: markerColor(event),
        shape: event.type === 'GOAL' ? 'goal' : 'card',
        title: `${minute}${event.label}${team}`,
        active,
      }
    })
})

const PHASE_MARKER_DEFS = [
  { type: 'FIRST_HALF_START', short: 'KO', label: 'Kick-off' },
  { type: 'FIRST_HALF_END', short: 'HT', label: 'Half-time' },
  { type: 'SECOND_HALF_START', short: '2H', label: 'Second half' },
  { type: 'SECOND_HALF_END', short: 'FT', label: 'Full time' },
] as const

const phaseMarkers = computed(() => {
  if (!meta.value || playback.duration <= 0) return []
  const start = playback.rangeStart
  const end = playback.rangeEnd
  return PHASE_MARKER_DEFS.flatMap((def) => {
    const event = meta.value?.events.find((item) => item.type === def.type)
    if (!event || event.t_sec < start || event.t_sec > end) return []
    return [
      {
        key: def.type,
        short: def.short,
        label: def.label,
        tSec: event.t_sec,
        leftPct: positionPct(event.t_sec),
      },
    ]
  })
})

function seekTo(tSec: number): void {
  playback.pause()
  playback.seek(tSec)
}

function seekFromClick(tSec: number, event: MouseEvent): void {
  if (event.detail > 0 && event.currentTarget instanceof HTMLElement) {
    event.currentTarget.blur()
  }
  seekTo(tSec)
}

function onMarkerClick(marker: SliderMarker, event: MouseEvent): void {
  if (event.detail > 0 && event.currentTarget instanceof HTMLElement) {
    event.currentTarget.blur()
  }
  filters.toggleDrill(marker.event)
}

const drillLabel = computed(() => {
  const event = filters.drilledEvent
  if (!event) return ''
  const minute = event.minute > 0 ? `${event.minute}' ` : ''
  const team = event.team_name ? ` — ${event.team_name}` : ''
  return `${minute}${event.label}${team}`
})

function onSliderInput(event: Event): void {
  const target = event.target as HTMLInputElement
  const value = Number(target.value)
  if (!Number.isFinite(value)) return
  playback.scrub(value)
}

function onKeydown(event: KeyboardEvent): void {
  if (event.code !== 'Space' && event.key !== ' ') return
  const target = event.target
  if (target instanceof HTMLElement) {
    if (target.isContentEditable) return
    const tag = target.tagName
    if (tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'BUTTON') return
    if (tag === 'INPUT' && (target as HTMLInputElement).type !== 'range') return
  }
  event.preventDefault()
  if (event.repeat) return
  playback.toggle()
}

onMounted(() => {
  window.addEventListener('keydown', onKeydown)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
  playback.pause()
})
</script>

<template>
  <section class="playback" aria-label="Playback controls">
    <button
      type="button"
      class="play-button"
      :aria-label="playback.playing ? LABELS.playbackPauseAria : LABELS.playbackPlayAria"
      :title="playback.playing ? LABELS.playbackPauseTitle : LABELS.playbackPlayTitle"
      :disabled="playback.duration <= 0"
      @click="playback.toggle()"
    >
      {{ playback.playing ? '⏸' : '▶' }}
    </button>

    <label class="speed-control">
      <span class="sr-only">{{ LABELS.speedAria }}</span>
      <select v-model.number="playback.speed" class="speed-select" :title="LABELS.speedTitle">
        <option v-for="value in SPEEDS" :key="value" :value="value">{{ value }}×</option>
      </select>
    </label>

    <div class="slider-area">
      <div class="marker-lane">
        <button
          v-for="marker in markers"
          :key="marker.key"
          type="button"
          class="event-marker"
          :class="[`marker-${marker.shape}`, { active: marker.active }]"
          :style="{ left: `${marker.leftPct}%`, backgroundColor: marker.color }"
          :title="
            marker.active
              ? `Exit drill-down for ${marker.title}`
              : `Drill down to ${marker.title} (±10 min)`
          "
          :aria-label="`Drill down to ${marker.title}`"
          :aria-pressed="marker.active"
          @click="onMarkerClick(marker, $event)"
        />
      </div>

      <div class="track-lane">
        <div class="phase-bands" aria-hidden="true">
          <div
            v-for="band in bands"
            :key="band.key"
            class="phase-band"
            :class="`phase-band-${band.key}`"
            :style="{
              left: `${band.leftPct}%`,
              width: `${band.widthPct}%`,
              backgroundColor: band.color,
            }"
            :title="band.label"
          />
        </div>
        <input
          class="slider-input"
          type="range"
          :min="playback.rangeStart"
          :max="playback.rangeEnd"
          :step="SLIDER_STEP"
          :value="playback.sliderValue"
          :disabled="playback.duration <= 0"
          :aria-label="LABELS.sliderAria"
          :aria-valuetext="clock.primary"
          @pointerdown="playback.pause()"
          @input="onSliderInput"
        />
      </div>

      <div class="phase-label-lane">
        <button
          v-for="phaseMarker in phaseMarkers"
          :key="phaseMarker.key"
          type="button"
          class="phase-marker"
          :style="{ left: `${phaseMarker.leftPct}%` }"
          :title="`Seek to ${phaseMarker.label}`"
          :aria-label="`Seek to ${phaseMarker.label}`"
          @click="seekFromClick(phaseMarker.tSec, $event)"
        >
          {{ phaseMarker.short }}
        </button>
      </div>
    </div>

    <div class="match-clock">
      <button
        v-if="filters.drilledEvent"
        type="button"
        class="drill-chip"
        :style="{
          borderColor: DRILL_COLORS.chipBorder,
          backgroundColor: DRILL_COLORS.chipBackground,
        }"
        :title="LABELS.drillExitTitle"
        @click="filters.exitDrill()"
      >
        {{ LABELS.drilledPrefix }} {{ drillLabel }}
      </button>
      <span class="clock-primary">{{ clock.primary }}</span>
      <span v-if="clock.period" class="clock-period">{{ clock.period }}</span>
    </div>

    <OutcomeToggle />
  </section>
</template>

<style scoped>
.playback {
  display: grid;
  grid-template-columns: auto auto minmax(0, 1fr) auto auto;
  align-items: center;
  gap: var(--playback-gap);
  padding: var(--playback-padding);
  border-bottom: var(--border-width) solid var(--color-hairline);
  background: var(--color-panel);
}

.play-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: var(--play-button-size);
  height: var(--play-button-size);
  border: var(--border-width) solid var(--color-border);
  border-radius: var(--radius-pill);
  background: var(--color-panel-raised);
  color: var(--color-text-strong);
  font-size: var(--font-base);
  line-height: var(--leading-tight);
  cursor: pointer;
  transition:
    border-color var(--motion-fast) ease,
    background-color var(--motion-fast) ease;
}

.play-button:hover:not(:disabled) {
  border-color: var(--color-accent);
  background: var(--tint-active-row);
}

.play-button:disabled {
  opacity: var(--disabled-opacity);
  cursor: not-allowed;
}

.speed-control {
  display: inline-flex;
}

.speed-select {
  height: var(--control-height);
  padding: var(--playback-speed-padding);
  border: var(--border-width) solid var(--color-border);
  border-radius: var(--radius-sm);
  background: var(--color-panel-inset);
  color: var(--color-text);
  font-family: var(--font-mono);
  font-size: var(--font-sm);
  font-variant-numeric: tabular-nums;
  cursor: pointer;
}

.slider-area {
  min-width: 0;
}

.marker-lane {
  position: relative;
  height: var(--playback-marker-lane-height);
}

.event-marker {
  position: absolute;
  top: 0;
  transform: translateX(-50%);
  padding: 0;
  border: none;
  cursor: pointer;
}

.event-marker.marker-goal {
  top: var(--playback-goal-top);
  width: var(--playback-goal-size);
  height: var(--playback-goal-size);
  border-radius: var(--radius-pill);
}

.event-marker.marker-card {
  width: var(--playback-card-width);
  height: var(--playback-card-height);
  border-radius: var(--playback-marker-radius);
}

.event-marker:hover,
.event-marker:focus-visible {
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

.phase-band-half_time {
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

.match-clock {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: var(--playback-clock-gap);
  min-width: var(--playback-clock-min-width);
  font-variant-numeric: tabular-nums;
}

.drill-chip {
  max-width: var(--playback-drill-max-width);
  padding: var(--space-3xs) var(--space-sm);
  border: var(--border-width) solid;
  border-radius: var(--radius-pill);
  color: var(--color-text);
  font: inherit;
  font-size: var(--font-xs);
  line-height: var(--leading-tight);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  cursor: pointer;
  transition: border-color var(--motion-fast) ease;
}

.drill-chip:hover {
  border-color: var(--color-text);
}

.clock-primary {
  font-family: var(--font-mono);
  font-size: var(--font-clock);
  font-weight: var(--weight-semibold);
  line-height: var(--leading-tight);
  letter-spacing: var(--tracking-tight);
  color: var(--color-text-strong);
  white-space: nowrap;
}

.clock-period {
  font-family: var(--font-mono);
  font-size: var(--font-xs);
  letter-spacing: var(--tracking-wide);
  color: var(--color-muted);
}

.sr-only {
  position: absolute;
  width: var(--sr-only-size);
  height: var(--sr-only-size);
  padding: 0;
  margin: calc(-1 * var(--sr-only-size));
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}
</style>
