<script setup lang="ts">
import { computed } from 'vue'
import { LABELS, TIMELINE_COLORS } from '../../shared/constants'
import { eventShape, type EventShape } from '../../shared/compare'
import type { MatchEvent } from '../../shared/types'
import { useGameStore } from '../../stores/game'
import { matchEventKey, useFiltersStore } from '../../stores/filters'
import { usePlaybackStore } from '../../stores/playback'

const gameStore = useGameStore()
const filters = useFiltersStore()
const playback = usePlaybackStore()

const currentSecond = computed(() => playback.sliderValue)

interface TimelineItem {
  event: MatchEvent
  key: string
  minuteLabel: string
  shape: EventShape
}

const PHASE_SHORT: Record<string, string> = {
  FIRST_HALF_START: 'KO',
  FIRST_HALF_END: 'HT',
  SECOND_HALF_START: '2H',
  SECOND_HALF_END: 'FT',
}

const items = computed<TimelineItem[]>(() => {
  const meta = gameStore.meta
  const nSeconds = meta?.n_seconds ?? 0
  if (!meta || nSeconds <= 0) return []
  return meta.events
    .filter((event) => event.t_sec >= 0 && event.t_sec < nSeconds)
    .map((event) => ({
      event,
      key: matchEventKey(event),
      minuteLabel:
        event.minute > 0
          ? `${event.minute}'`
          : (PHASE_SHORT[event.type] ?? '—'),
      shape: eventShape(event),
    }))
})
</script>

<template>
  <section class="timeline" aria-label="Match event timeline">
    <details open class="timeline-details">
      <summary class="timeline-summary section-heading-row">
        <span class="section-heading">{{ LABELS.timelineHeading }}</span>
        <span class="section-count">{{ items.length }} {{ LABELS.timelineCountSuffix }}</span>
      </summary>
      <p v-if="items.length === 0" class="timeline-empty">{{ LABELS.timelineEmpty }}</p>
      <div v-else class="event-list">
        <button
          v-for="item in items"
          :key="item.key"
          type="button"
          class="list-row event-row"
          :class="[
            `shape-${item.shape}`,
            {
              active: filters.drilledKey === item.key,
              played: item.event.t_sec <= currentSecond,
              future: item.event.t_sec > currentSecond,
            },
          ]"
          :aria-pressed="filters.drilledKey === item.key"
          :title="
            filters.drilledKey === item.key
              ? `Exit drill-down for ${item.event.label}`
              : `Drill down to ${item.event.label} (±10 min)`
          "
          @click="filters.toggleDrill(item.event)"
        >
          <span class="event-minute">{{ item.minuteLabel }}</span>
          <span class="event-shape" :class="`event-shape-${item.shape}`" aria-hidden="true" />
          <span class="event-label">{{ item.event.label }}</span>
          <span v-if="item.event.team_name" class="event-team">{{ item.event.team_name }}</span>
        </button>
      </div>
    </details>
  </section>
</template>

<style scoped>
.timeline-details {
  min-width: 0;
}

.timeline-summary {
  cursor: pointer;
  user-select: none;
}

.timeline-empty {
  margin: 0;
  padding-top: var(--space-xs);
  color: var(--color-muted);
  font-size: var(--font-sm);
}

.event-list {
  display: flex;
  flex-direction: column;
  max-height: var(--timeline-max-height);
  overflow-y: auto;
}

.event-row {
  display: grid;
  grid-template-columns: var(--timeline-minute-width) var(--timeline-tick-size) minmax(0, 1fr) auto;
  align-items: center;
  gap: var(--timeline-row-gap);
  width: 100%;
  border: none;
  border-radius: 0;
  background: transparent;
  color: var(--color-text);
  text-align: left;
  cursor: pointer;
}

.event-row.active {
  background: v-bind('TIMELINE_COLORS.activeBackground');
}

.event-row.future {
  opacity: v-bind('TIMELINE_COLORS.futureOpacity');
}

.event-minute {
  font-family: var(--font-mono);
  color: var(--color-muted);
  font-variant-numeric: tabular-nums;
  font-size: var(--font-xs);
}

.event-label {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.event-team {
  color: var(--color-muted);
  font-size: var(--font-xs);
  white-space: nowrap;
}

.shape-goal .event-label {
  color: v-bind('TIMELINE_COLORS.goal');
  font-weight: var(--weight-semibold);
}

.shape-card-yellow .event-label {
  color: v-bind('TIMELINE_COLORS.card');
}

.shape-card-red .event-label,
.shape-var .event-label {
  color: v-bind('TIMELINE_COLORS.var');
}

.shape-phase .event-label {
  color: var(--color-muted);
}
</style>
