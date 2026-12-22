<script setup lang="ts">
import { ref } from "vue";

import { VENUE_COLORS } from "../../shared/constants";
import type { VenueMeta } from "../../shared/types";
import { useDataStore } from "../../stores/data";
import { useFiltersStore } from "../../stores/filters";

const filters = useFiltersStore();
const data = useDataStore();
const dragIndex = ref<number | null>(null);

function toggle(venue: VenueMeta) {
  if (!hasOutcome(venue)) return;
  filters.toggle(venue.slug);
}

function hasOutcome(venue: VenueMeta): boolean {
  return !!venue.instruments[data.outcome];
}

function onDragStart(index: number) {
  dragIndex.value = index;
}

function onDragOver(event: DragEvent, index: number) {
  event.preventDefault();
  if (dragIndex.value === null || dragIndex.value === index) return;
  filters.move(dragIndex.value, index);
  dragIndex.value = index;
}

function onDrop(event: DragEvent) {
  event.preventDefault();
  dragIndex.value = null;
}
</script>

<template>
  <section class="venue-list">
    <h2>Markets <span class="hint">click to toggle · drag to reorder</span></h2>
    <ol>
      <li
        v-for="(venue, index) in filters.teamVenues"
        :key="venue.slug"
        draggable="true"
        :class="{ hidden: !filters.isVisible(venue.slug) }"
        @dragstart="onDragStart(index)"
        @dragover="onDragOver($event, index)"
        @drop="onDrop"
        @dragend="dragIndex = null"
      >
        <span class="grip" aria-hidden="true">⠿</span>
        <button
          type="button"
          class="entry"
          :aria-pressed="filters.isVisible(venue.slug)"
          :disabled="!hasOutcome(venue)"
          :title="
            hasOutcome(venue)
              ? undefined
              : `${data.outcome} market not ingested for ${venue.label}`
          "
          @click="toggle(venue)"
        >
          <span
            class="swatch"
            :style="{ background: VENUE_COLORS[venue.slug] ?? '#888' }"
          />
          <span class="name">{{ venue.label }}</span>
          <span v-if="venue.low_data" class="badge">low data</span>
          <span v-if="!hasOutcome(venue)" class="badge warn">no {{ data.outcome }}</span>
          <span class="state">{{ filters.isVisible(venue.slug) ? "on" : "off" }}</span>
        </button>
      </li>
    </ol>
  </section>
</template>

<style scoped>
.venue-list h2 {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.5rem;
  margin: 0 0 0.5rem;
  font-size: 0.72rem;
  font-weight: 500;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  opacity: 0.75;
}

.hint {
  font-size: 0.62rem;
  letter-spacing: 0;
  text-transform: none;
  opacity: 0.55;
}

ol {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

li {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  border-radius: var(--radius-sm);
}

li:hover {
  background: var(--hover);
}

li.hidden {
  opacity: 0.55;
}

.grip {
  padding: 0 0.3rem;
  cursor: grab;
  opacity: 0.4;
  font-size: 0.8rem;
}

.entry {
  flex: 1;
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.35rem 0.3rem;
  border: none;
  background: transparent;
  color: inherit;
  font: inherit;
  font-size: 0.78rem;
  text-align: left;
  cursor: pointer;
}

.entry:disabled {
  cursor: default;
  opacity: 0.5;
}

.swatch {
  width: 9px;
  height: 9px;
  border-radius: 2px;
  flex: none;
}

.name {
  flex: 1;
}

.badge {
  padding: 0.02rem 0.3rem;
  border-radius: var(--radius-xs);
  background: var(--danger-soft);
  color: #ef9a9a;
  font-size: 0.58rem;
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

.badge.warn {
  background: var(--warn-soft);
  color: var(--warn);
}

.state {
  width: 1.8rem;
  text-align: right;
  font-size: 0.62rem;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  opacity: 0.5;
}
</style>
