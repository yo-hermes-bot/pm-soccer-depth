<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, watch } from 'vue'
import {
  DRILL_COLORS,
  LABELS,
  PLAYBACK_COLORS,
  SLIDER_STEP,
  SPEEDS,
} from '../../shared/constants'
import { formatClock, getPhaseTimes as getSharedPhaseTimes } from '../../shared/compare'
import type {
  TimelineMarker,
  TimelinePhaseBand,
  TimelinePhaseMarker,
} from '../../shared/timeline'
import type { MatchEvent } from '../../shared/types'
import TimelineSlider from '../../shared/TimelineSlider.vue'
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
const sharedPhases = computed(() => (meta.value ? getSharedPhaseTimes(meta.value) : null))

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
  return {
    primary: formatClock(Math.round(playback.currentSec), sharedPhases.value),
    period: matchClockAt(playback.currentSec, phases.value).period,
  }
})

interface RawPhaseBand {
  key: string
  label: string
  from: number | null
  to: number | null
  color: string
  striped?: boolean
}

const bands = computed<TimelinePhaseBand[]>(() => {
  if (!meta.value || playback.duration <= 0) return []
  const p = phases.value
  const last = Math.max(0, playback.duration - 1)
  const raw: RawPhaseBand[] = [
    { key: 'pre', label: 'Pre-match', from: 0, to: p.firstHalfStart, color: PLAYBACK_COLORS.bandPre },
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
      striped: true,
    },
    {
      key: 'second_half',
      label: 'Second half',
      from: p.secondHalfStart,
      to: p.secondHalfEnd,
      color: PLAYBACK_COLORS.bandSecondHalf,
    },
    { key: 'post', label: 'Post-match', from: p.secondHalfEnd, to: last, color: PLAYBACK_COLORS.bandPost },
  ]

  return raw.flatMap<TimelinePhaseBand>((segment) => {
    if (segment.from === null || segment.to === null || segment.to <= segment.from) return []
    return [
      {
        key: segment.key,
        label: segment.label,
        from: segment.from,
        to: segment.to,
        color: segment.color,
        striped: segment.striped,
      },
    ]
  })
})

function isMarkerEvent(event: MatchEvent): boolean {
  return event.type === 'GOAL' || event.type.includes('CARD')
}

function markerColor(event: MatchEvent): string {
  if (event.type === 'GOAL') return PLAYBACK_COLORS.goalMarker
  if (event.type.includes('RED')) return PLAYBACK_COLORS.redCardMarker
  return PLAYBACK_COLORS.yellowCardMarker
}

interface PlaybackMarker extends TimelineMarker {
  event: MatchEvent
}

const markers = computed<PlaybackMarker[]>(() => {
  if (!meta.value || playback.duration <= 0) return []
  return meta.value.events.filter(isMarkerEvent).map((event, index) => {
    const minute = event.minute > 0 ? `${event.minute}' ` : ''
    const team = event.team_name ? ` — ${event.team_name}` : ''
    const active = filters.drilledKey === matchEventKey(event)
    const baseTitle = `${minute}${event.label}${team}`
    return {
      key: `${event.type}-${event.t_sec}-${index}`,
      event,
      tSec: event.t_sec,
      shape: event.type === 'GOAL' ? 'goal' : 'card',
      color: markerColor(event),
      title: active
        ? `Exit drill-down for ${baseTitle}`
        : `Drill down to ${baseTitle} (±10 min)`,
      ariaLabel: `Drill down to ${baseTitle}`,
      active,
      interactive: true,
    }
  })
})

const PHASE_MARKER_DEFS = [
  { type: 'FIRST_HALF_START', short: 'KO', label: 'Kick-off' },
  { type: 'FIRST_HALF_END', short: 'HT', label: 'Half-time' },
  { type: 'SECOND_HALF_START', short: '2H', label: 'Second half' },
  { type: 'SECOND_HALF_END', short: 'FT', label: 'Full time' },
] as const

const phaseMarkers = computed<TimelinePhaseMarker[]>(() => {
  if (!meta.value || playback.duration <= 0) return []
  return PHASE_MARKER_DEFS.flatMap((def) => {
    const event = meta.value?.events.find((item) => item.type === def.type)
    if (!event) return []
    return [
      {
        key: def.type,
        short: def.short,
        label: def.label,
        tSec: event.t_sec,
      },
    ]
  })
})

function seekTo(tSec: number): void {
  playback.pause()
  playback.seek(tSec)
}

function onMarkerClick(marker: TimelineMarker): void {
  const match = markers.value.find((item) => item.key === marker.key)
  if (match) filters.toggleDrill(match.event)
}

const drillLabel = computed(() => {
  const event = filters.drilledEvent
  if (!event) return ''
  const minute = event.minute > 0 ? `${event.minute}' ` : ''
  const team = event.team_name ? ` — ${event.team_name}` : ''
  return `${minute}${event.label}${team}`
})

function onSliderInput(sec: number): void {
  playback.scrub(sec)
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

    <TimelineSlider
      class="playback-slider"
      :value="playback.sliderValue"
      :min="playback.rangeStart"
      :max="playback.rangeEnd"
      :step="SLIDER_STEP"
      :disabled="playback.duration <= 0"
      :clock-text="clock.primary"
      :ariaLabel="LABELS.sliderAria"
      :ariaValueText="clock.primary"
      :phase-bands="bands"
      :markers="markers"
      :phase-markers="phaseMarkers"
      @input="onSliderInput"
      @scrub-start="playback.pause()"
      @marker-click="onMarkerClick"
      @phase-seek="seekTo"
    />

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

    <OutcomeToggle class="playback-outcome" />
  </section>
</template>

<style scoped>
.playback {
  position: sticky;
  top: 0;
  z-index: var(--timeline-slider-sticky-z-index);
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

.playback-slider {
  min-width: 0;
}

@media (max-width: 767px) {
  .playback {
    grid-template-columns: auto auto minmax(0, 1fr);
    grid-template-areas:
      'play speed clock'
      'slider slider slider'
      'outcome outcome outcome';
    gap: var(--space-sm);
  }

  .play-button {
    grid-area: play;
  }

  .speed-control {
    grid-area: speed;
  }

  .playback-slider {
    grid-area: slider;
  }

  .match-clock {
    grid-area: clock;
  }

  .playback-outcome {
    grid-area: outcome;
    justify-self: start;
  }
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
