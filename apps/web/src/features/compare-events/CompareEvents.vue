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
          <span>{{ item.label }}</span>
          <small v-if="item.teamAbbr" class="event-team">{{ item.teamAbbr }}</small>
          <span v-if="item.score" class="event-score">{{ item.score }}</span>
        </span>
      </button>
    </nav>
  </aside>
</template>

<style scoped>
.compare-events {
  position: sticky;
  top: 64px;
  flex: 0 0 12rem;
  min-width: 0;
  align-self: flex-start;
}

.minor-toggle {
  display: flex;
  gap: 8px;
  padding: 4px 0;
  color: var(--color-muted);
  font-family: var(--font-mono);
  font-size: var(--font-sm);
  cursor: pointer;
}

.event-list {
  max-height: 65vh;
  overflow-y: auto;
  scrollbar-width: thin;
  scrollbar-color: var(--color-border) transparent;
}

.event-row {
  display: grid;
  grid-template-columns: 30px 18px minmax(0, 1fr);
  gap: 4px;
  width: 100%;
  padding: 5px 6px;
  border: 0;
  border-left: 2px solid var(--color-border);
  border-radius: 0;
  background: none;
  color: var(--color-text);
  font-family: var(--font-mono);
  font-size: var(--font-sm);
  text-align: left;
  cursor: pointer;
}

.event-row:hover {
  background: var(--color-panel);
}

.event-row.selected {
  border-left-color: var(--color-accent);
  background: var(--color-panel);
}

.event-row.goal {
  font-weight: var(--weight-bold);
}

.event-minute,
.event-team {
  color: var(--color-muted);
}

.event-icon {
  text-align: center;
}

.event-text {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0 4px;
  min-width: 0;
}

.event-score {
  margin-left: 4px;
  font-variant-numeric: tabular-nums;
}

@media (max-width: 767px) {
  .compare-events {
    position: static;
    flex-basis: auto;
    width: 100%;
  }

  .event-list {
    max-height: 40vh;
  }
}
</style>
