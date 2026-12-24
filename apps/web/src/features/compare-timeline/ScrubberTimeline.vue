<script setup lang="ts">
import { computed } from 'vue'
import {
  COMPARE_TIMELINE_LABELS,
  PLAYBACK_COLORS,
  SLIDER_STEP,
} from '../../shared/constants'
import {
  formatClock,
  getCompareEvents,
  getPhaseBands,
  getScoreStretches,
} from '../../shared/compare'
import type {
  TimelineMarker,
  TimelinePhaseBand,
  TimelinePhaseMarker,
  TimelineScoreStretch,
} from '../../shared/timeline'
import TimelineSlider from '../../shared/TimelineSlider.vue'
import { useCompareStore } from '../../stores/compare'

const store = useCompareStore()

const disabled = computed(
  () => !store.meta || store.windowEnd <= store.windowStart,
)

const bands = computed<TimelinePhaseBand[]>(() =>
  store.meta ? getPhaseBands(store.meta) : [],
)

function isRedCard(type: string): boolean {
  return /RED|SECOND_YELLOW/.test(type)
}

const markers = computed<TimelineMarker[]>(() => {
  const meta = store.meta
  if (!meta) return []
  return getCompareEvents(meta, store.minorEvents).flatMap<TimelineMarker>((item) => {
    if (item.icon === '•') return []
    const t = item.event.t_sec
    const type = item.event.type
    const title = `${item.label} ${formatClock(Math.round(t), store.phases)}`
    const key = `${item.index}-${type}`
    if (type === 'GOAL') {
      return [
        {
          key,
          tSec: t,
          shape: 'goal',
          color: PLAYBACK_COLORS.goalMarker,
          title,
          ariaLabel: title,
        },
      ]
    }
    if (type === 'YELLOW_CARD' || isRedCard(type)) {
      return [
        {
          key,
          tSec: t,
          shape: 'card',
          color: isRedCard(type)
            ? PLAYBACK_COLORS.redCardMarker
            : PLAYBACK_COLORS.yellowCardMarker,
          title,
          ariaLabel: title,
        },
      ]
    }
    return [
      {
        key,
        tSec: t,
        shape: 'icon',
        icon: item.icon,
        title,
        ariaLabel: title,
      },
    ]
  })
})

const phaseMarkers = computed<TimelinePhaseMarker[]>(() => {
  const phases = store.phases
  if (!phases) return []
  return [
    { key: 'FIRST_HALF_START', tSec: phases.kickoff, short: 'KO', label: 'Kick-off' },
    { key: 'FIRST_HALF_END', tSec: phases.halfTime, short: 'HT', label: 'Half-time' },
    { key: 'SECOND_HALF_START', tSec: phases.secondHalf, short: '2H', label: 'Second half' },
    { key: 'SECOND_HALF_END', tSec: phases.fullTime, short: 'FT', label: 'Full time' },
  ]
})

const scoreStretches = computed<TimelineScoreStretch[]>(() =>
  store.meta
    ? getScoreStretches(store.meta).map((stretch) => ({
        key: stretch.key,
        from: stretch.from,
        to: stretch.to,
        color: stretch.color,
        label: stretch.label,
      }))
    : [],
)

function onSliderInput(sec: number): void {
  store.seek(sec)
}

function onSliderSeekEnd(sec: number): void {
  store.seek(sec)
  if (!store.playing) store.syncTimeToUrl()
}

function onPhaseSeek(sec: number): void {
  store.seek(sec)
  if (!store.playing) store.syncTimeToUrl()
}
</script>

<template>
  <div class="scrubber">
    <TimelineSlider
      :value="store.currentSec"
      :min="store.windowStart"
      :max="store.windowEnd"
      :step="SLIDER_STEP"
      :disabled="disabled"
      :clock-text="store.clockText"
      :ariaLabel="COMPARE_TIMELINE_LABELS.scrubberAria"
      :ariaValueText="store.clockText"
      :phase-bands="bands"
      :markers="markers"
      :phase-markers="phaseMarkers"
      :score-stretches="scoreStretches"
      @input="onSliderInput"
      @seek-end="onSliderSeekEnd"
      @phase-seek="onPhaseSeek"
    />
  </div>
</template>

<style scoped>
.scrubber {
  margin-top: var(--space-2xs);
  font-family: var(--font-mono);
  font-variant-numeric: tabular-nums;
}
</style>
