<script setup lang="ts">
import { computed, ref } from 'vue'
import { THEME_COLORS, VENUE_COLORS, VENUE_LIST } from '../../shared/constants'
import { useGameStore } from '../../stores/game'
import { useFiltersStore } from '../../stores/filters'

const gameStore = useGameStore()
const filters = useFiltersStore()

const draggingSlug = ref<string | null>(null)
const overSlug = ref<string | null>(null)

const venues = computed(() => filters.orderedVenues)

function venueColor(slug: string): string {
  return VENUE_COLORS[slug] ?? THEME_COLORS.muted
}

function venueTitle(notes: string[]): string {
  return notes.length > 0 ? notes.join(' · ') : 'Drag to reorder'
}

function onDragStart(event: DragEvent, slug: string): void {
  draggingSlug.value = slug
  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('text/plain', slug)
  }
}

function onDragOver(event: DragEvent, slug: string): void {
  if (!draggingSlug.value) return
  event.preventDefault()
  if (event.dataTransfer) event.dataTransfer.dropEffect = 'move'
  overSlug.value = slug
}

function onDrop(event: DragEvent, slug: string): void {
  event.preventDefault()
  const from = draggingSlug.value
  if (from) filters.moveVenue(from, slug)
  draggingSlug.value = null
  overSlug.value = null
}

function onDragLeave(slug: string): void {
  if (overSlug.value === slug) overSlug.value = null
}

function onDragEnd(): void {
  draggingSlug.value = null
  overSlug.value = null
}
</script>

<template>
  <section class="venue-list" aria-label="Venues">
    <header class="venue-header">
      <h2 class="venue-heading">Venues</h2>
      <span class="venue-count">{{ filters.visibleVenues.length }}/{{ venues.length }} shown</span>
    </header>
    <p v-if="!gameStore.meta" class="venue-empty">No venues loaded.</p>
    <ul v-else class="venue-rows">
      <li
        v-for="venue in venues"
        :key="venue.slug"
        class="venue-row"
        :class="{
          hidden: !filters.isVenueVisible(venue.slug),
          dragging: draggingSlug === venue.slug,
          'drag-over': overSlug === venue.slug && draggingSlug !== venue.slug,
        }"
        draggable="true"
        :title="venueTitle(venue.notes)"
        @dragstart="onDragStart($event, venue.slug)"
        @dragover="onDragOver($event, venue.slug)"
        @dragleave="onDragLeave(venue.slug)"
        @drop="onDrop($event, venue.slug)"
        @dragend="onDragEnd"
      >
        <span class="drag-handle" aria-hidden="true">{{ VENUE_LIST.handle }}</span>
        <input
          class="venue-toggle"
          type="checkbox"
          :checked="filters.isVenueVisible(venue.slug)"
          :aria-label="`Show ${venue.label}`"
          @change="filters.toggleVenue(venue.slug)"
          @dragstart.stop.prevent
        />
        <span class="venue-swatch" :style="{ color: venueColor(venue.slug) }" />
        <span class="venue-label">{{ venue.label }}</span>
        <span v-if="venue.low_data" class="low-data-badge">{{ VENUE_LIST.lowDataLabel }}</span>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.venue-list {
  padding: 0.65rem 0.75rem;
  border: 1px solid var(--color-grid);
  border-radius: var(--radius);
  background: var(--color-panel);
}

.venue-header {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  margin-bottom: 0.45rem;
}

.venue-heading {
  margin: 0;
  font-size: 0.78rem;
  font-weight: 600;
  letter-spacing: 0.05em;
  text-transform: uppercase;
}

.venue-count {
  color: var(--color-muted);
  font-size: 0.7rem;
  font-variant-numeric: tabular-nums;
}

.venue-empty {
  margin: 0;
  color: var(--color-muted);
  font-size: 0.78rem;
}

.venue-rows {
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.venue-row {
  display: flex;
  align-items: center;
  gap: 0.45rem;
  padding: 0.3rem 0.35rem;
  border: 1px solid transparent;
  border-radius: 4px;
  font-size: 0.78rem;
  cursor: grab;
  user-select: none;
}

.venue-row:hover {
  border-color: var(--color-grid);
}

.venue-row.dragging {
  opacity: 0.45;
}

.venue-row.drag-over {
  border-color: v-bind('VENUE_LIST.dragOverBorder');
  background: v-bind('VENUE_LIST.dragOverBackground');
}

.venue-row.hidden .venue-label,
.venue-row.hidden .venue-swatch {
  opacity: 0.4;
}

.drag-handle {
  color: var(--color-muted);
  font-size: 0.72rem;
  letter-spacing: -0.1em;
}

.venue-toggle {
  margin: 0;
  accent-color: v-bind('VENUE_COLORS.polymarket');
  cursor: pointer;
}

.venue-swatch {
  display: inline-block;
  width: 9px;
  height: 9px;
  border: 1.5px solid currentColor;
  border-radius: 2px;
  background: currentColor;
  flex: none;
}

.venue-label {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.low-data-badge {
  padding: 0.05rem 0.3rem;
  border: 1px solid v-bind('VENUE_LIST.lowDataBadgeColor');
  border-radius: 3px;
  color: v-bind('VENUE_LIST.lowDataBadgeColor');
  font-size: 0.62rem;
  white-space: nowrap;
}
</style>
