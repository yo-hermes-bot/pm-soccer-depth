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
    <header class="section-heading-row">
      <h2 class="section-heading">{{ COMPARE_EVENTS_LABELS.heading }}</h2>
      <span class="section-count">
        {{ events.length }} {{ COMPARE_EVENTS_LABELS.countSuffix }}
      </span>
    </header>

    <label class="checkbox-row minor-toggle">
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
        class="list-row event-row"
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
        <span class="event-shape" :class="`event-shape-${item.shape}`" aria-hidden="true" />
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

.minor-toggle {
  padding: var(--space-xs) 0;
}

.event-list {
  max-height: 65vh;
  overflow-y: auto;
  scrollbar-width: thin;
  scrollbar-color: var(--color-border) transparent;
}

.event-row {
  display: grid;
  grid-template-columns: var(--timeline-minute-width) var(--space-xl) minmax(0, 1fr);
  align-items: center;
  gap: var(--timeline-row-gap);
  width: 100%;
  border: none;
  border-radius: 0;
  background: transparent;
  color: var(--color-text);
  font-family: var(--font-family);
  text-align: left;
  cursor: pointer;
}

.event-row.selected {
  background: var(--tint-active-row);
}

.event-minute,
.event-score {
  font-family: var(--font-mono);
  font-size: var(--font-xs);
  font-variant-numeric: tabular-nums;
  color: var(--color-muted);
}

.event-team {
  font-size: var(--font-xs);
  font-variant-numeric: tabular-nums;
  color: var(--color-muted);
}

.event-row.goal .event-label {
  font-weight: var(--weight-semibold);
  color: var(--color-text-strong);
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
