<script setup lang="ts">
import { computed } from 'vue'
import { COMPARE_EVENTS_LABELS } from '../../shared/constants'
import { getCompareEvents } from '../../shared/compare'
import { useCompareStore } from '../../stores/compare'

const store = useCompareStore()

const events = computed(() =>
  store.meta ? getCompareEvents(store.meta, store.minorEvents) : [],
)

function onMinorChange(event: Event): void {
  store.minorEvents = (event.target as HTMLInputElement).checked
}
</script>

<template>
  <aside class="compare-events" :aria-label="COMPARE_EVENTS_LABELS.sidebarAria">
    <header class="events-header">
      <h2 class="events-heading">{{ COMPARE_EVENTS_LABELS.heading }}</h2>
      <span class="events-count">
        {{ events.length }} {{ COMPARE_EVENTS_LABELS.countSuffix }}
      </span>
    </header>

    <label class="minor-toggle">
      <input
        type="checkbox"
        :checked="store.minorEvents"
        @change="onMinorChange"
      />
      <span>{{ COMPARE_EVENTS_LABELS.minorToggle }}</span>
    </label>

    <nav class="event-list" :aria-label="COMPARE_EVENTS_LABELS.listAria">
      <button
        v-for="item in events"
        :key="`${item.index}-${item.event.type}`"
        type="button"
        class="event-row"
        :class="{
          goal: item.isGoal,
          selected: store.selectedEvent === item.event,
        }"
        :data-event-type="item.event.type"
        :data-event-index="item.index"
        :aria-pressed="store.selectedEvent === item.event"
        @click="store.selectEvent(item.event)"
      >
        <small class="event-minute">
          {{ item.minute != null ? `${item.minute}'` : '' }}
        </small>
        <span class="event-icon" aria-hidden="true">{{ item.icon }}</span>
        <span class="event-text">
          <span class="event-label">{{ item.label }}</span>
          <small v-if="item.teamAbbr" class="event-team">{{ item.teamAbbr }}</small>
          <span v-if="item.score" class="event-score">{{ item.score }}</span>
        </span>
      </button>
    </nav>
  </aside>
</template>

<style scoped>
.compare-events {
  width: 100%;
  min-width: 0;
}

.events-header {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--space-sm);
  padding: var(--timeline-summary-padding);
}

.events-heading {
  margin: 0;
  font-family: var(--font-family);
  font-size: var(--font-md);
  font-weight: var(--weight-semibold);
  letter-spacing: var(--tracking-normal);
  color: var(--color-text);
}

.events-count {
  font-family: var(--font-mono);
  font-size: var(--font-xs);
  font-variant-numeric: tabular-nums;
  color: var(--color-muted);
}

.minor-toggle {
  display: flex;
  align-items: center;
  gap: var(--space-sm);
  padding: var(--space-xs) 0;
  color: var(--color-muted);
  font-family: var(--font-mono);
  font-size: var(--font-xs);
  cursor: pointer;
}

.minor-toggle input {
  margin: 0;
  accent-color: var(--color-bid);
  cursor: pointer;
}

.event-list {
  max-height: 65vh;
  overflow-y: auto;
  border-top: var(--border-width) solid var(--color-hairline);
  scrollbar-width: thin;
  scrollbar-color: var(--color-border) transparent;
}

.event-row {
  display: grid;
  grid-template-columns: var(--timeline-minute-width) var(--space-xl) minmax(0, 1fr);
  align-items: center;
  gap: var(--timeline-row-gap);
  width: 100%;
  padding: var(--timeline-row-padding);
  border: none;
  border-bottom: var(--border-width) solid var(--color-hairline);
  border-left: var(--accent-bar-width) solid transparent;
  border-radius: 0;
  background: transparent;
  color: var(--color-text);
  font-family: var(--font-family);
  font-size: var(--font-sm);
  text-align: left;
  cursor: pointer;
  transition: background-color var(--motion-fast) ease;
}

.event-row:last-child {
  border-bottom: none;
}

.event-row:hover {
  background: var(--tint-row-hover);
}

.event-row.selected {
  border-left-color: var(--color-accent);
  background: var(--tint-active-row);
}

.event-minute,
.event-team,
.event-score {
  font-family: var(--font-mono);
  font-size: var(--font-xs);
  font-variant-numeric: tabular-nums;
  color: var(--color-muted);
}

.event-row.goal .event-label {
  font-weight: var(--weight-semibold);
  color: var(--color-text-strong);
}

.event-icon {
  text-align: center;
  font-size: var(--font-xs);
}

.event-text {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0 var(--space-2xs);
  min-width: 0;
}

.event-label {
  line-height: var(--leading-snug);
}

.event-score {
  color: var(--color-text);
}

@media (max-width: 767px) {
  .event-list {
    max-height: 40vh;
  }
}
</style>
