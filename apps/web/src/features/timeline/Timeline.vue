<script setup lang="ts">
import { computed } from 'vue'
import { TIMELINE_COLORS } from '../../shared/constants'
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
  tone: string
}

const PHASE_SHORT: Record<string, string> = {
  FIRST_HALF_START: 'KO',
  FIRST_HALF_END: 'HT',
  SECOND_HALF_START: '2H',
  SECOND_HALF_END: 'FT',
}

function toneFor(event: MatchEvent): string {
  if (event.type === 'GOAL') return 'goal'
  if (event.type.includes('CARD')) return 'card'
  if (event.type in PHASE_SHORT || event.tag === 'phase') return 'phase'
  if (event.type === 'GOAL_DISALLOWED' || event.type.includes('VAR')) return 'var'
  return 'other'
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
      tone: toneFor(event),
    }))
})
</script>

<template>
  <section class="timeline" aria-label="Match event timeline">
    <details open class="timeline-details">
      <summary class="timeline-summary">
        <span class="timeline-heading">Timeline</span>
        <span class="timeline-count">{{ items.length }} events</span>
      </summary>
      <p v-if="items.length === 0" class="timeline-empty">No timeline events in window.</p>
      <div v-else class="event-list">
        <button
          v-for="item in items"
          :key="item.key"
          type="button"
          class="event-row"
          :class="[
            `tone-${item.tone}`,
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
          <span class="event-label">{{ item.event.label }}</span>
          <span v-if="item.event.team_name" class="event-team">{{ item.event.team_name }}</span>
        </button>
      </div>
    </details>
  </section>
</template>

<style scoped>
.timeline {
  border: var(--border-width) solid var(--color-border);
  border-radius: var(--radius);
  background: var(--color-panel);
}

.timeline-summary {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  padding: var(--space-md) var(--space-lg);
  cursor: pointer;
  user-select: none;
}

.timeline-heading {
  font-size: var(--font-md);
  font-weight: var(--weight-semibold);
  letter-spacing: var(--tracking-wide);
  text-transform: uppercase;
}

.timeline-count {
  color: var(--color-muted);
  font-size: var(--font-sm);
  font-variant-numeric: tabular-nums;
}

.timeline-empty {
  margin: 0;
  padding: 0 var(--space-lg) var(--space-lg);
  color: var(--color-muted);
  font-size: var(--font-md);
}

.event-list {
  display: flex;
  flex-direction: column;
  max-height: 300px;
  overflow-y: auto;
  padding: 0 var(--space-sm) var(--space-md);
}

.event-row {
  display: grid;
  grid-template-columns: 2.4rem minmax(0, 1fr) auto;
  align-items: baseline;
  gap: var(--space-sm);
  width: 100%;
  padding: var(--space-xs) var(--space-sm);
  border: var(--border-width) solid transparent;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--color-text);
  font: inherit;
  font-size: var(--font-sm);
  text-align: left;
  cursor: pointer;
}

.event-row:hover {
  border-color: var(--color-border);
  background: v-bind('TIMELINE_COLORS.hoverBackground');
}

.event-row.active {
  border-color: v-bind('TIMELINE_COLORS.activeBorder');
  background: v-bind('TIMELINE_COLORS.activeBackground');
}

.event-row.played {
  box-shadow: inset 2px 0 0 v-bind('TIMELINE_COLORS.playedBorder');
  background: v-bind('TIMELINE_COLORS.playedBackground');
}

.event-row.future {
  opacity: v-bind('TIMELINE_COLORS.futureOpacity');
}

.event-row.played .event-minute {
  color: v-bind('TIMELINE_COLORS.playedBorder');
}

.event-minute {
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

.tone-goal .event-label {
  color: v-bind('TIMELINE_COLORS.goal');
  font-weight: var(--weight-semibold);
}

.tone-card .event-label {
  color: v-bind('TIMELINE_COLORS.card');
}

.tone-phase .event-label {
  color: var(--color-muted);
}

.tone-var .event-label {
  color: v-bind('TIMELINE_COLORS.var');
}
</style>
