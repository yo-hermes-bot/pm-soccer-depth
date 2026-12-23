<script setup lang="ts">
import { computed, ref } from 'vue'
import { LABELS, THEME_COLORS, VENUE_COLORS, VENUE_LIST } from '../../shared/constants'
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

function isUnavailable(slug: string): boolean {
  return !filters.isVenueAvailable(slug)
}

function unavailableLabel(): string {
  return `${gameStore.outcome}${VENUE_LIST.unavailableLabelSuffix}`
}

function venueTitle(venue: { slug: string; notes: string[] }): string {
  if (isUnavailable(venue.slug)) {
    const base = venue.notes.length > 0 ? ` · ${venue.notes.join(' · ')}` : ''
    return `${venue.slug}: ${gameStore.outcome} market unavailable${base}`
  }
  return venue.notes.length > 0 ? venue.notes.join(' · ') : 'Drag to reorder'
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
      <h2 class="venue-heading">{{ LABELS.venuesHeading }}</h2>
      <span class="venue-count">
        {{ filters.visibleVenues.length }}/{{ venues.length }} {{ LABELS.venuesShownSuffix }}
      </span>
    </header>
    <p v-if="!gameStore.meta" class="venue-empty">{{ LABELS.venuesEmpty }}</p>
    <ul v-else class="venue-rows">
      <li
        v-for="venue in venues"
        :key="venue.slug"
        class="venue-row"
        :class="{
          hidden: !filters.isVenueVisible(venue.slug),
          unavailable: isUnavailable(venue.slug),
          dragging: draggingSlug === venue.slug,
          'drag-over': overSlug === venue.slug && draggingSlug !== venue.slug,
        }"
        :draggable="!isUnavailable(venue.slug)"
        :title="venueTitle(venue)"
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
          :disabled="isUnavailable(venue.slug)"
          :aria-label="`Show ${venue.label}`"
          @change="filters.toggleVenue(venue.slug)"
          @dragstart.stop.prevent
        />
        <span class="venue-swatch" :style="{ color: venueColor(venue.slug) }" />
        <span class="venue-label">{{ venue.label }}</span>
        <span v-if="isUnavailable(venue.slug)" class="unavailable-badge">
          {{ unavailableLabel() }}
        </span>
        <span v-else-if="venue.low_data" class="low-data-badge">{{ VENUE_LIST.lowDataLabel }}</span>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.venue-header {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  margin-bottom: var(--space-xs);
}

.venue-heading {
  margin: 0;
  font-size: var(--font-md);
  font-weight: var(--weight-semibold);
  letter-spacing: var(--tracking-normal);
  color: var(--color-text);
}

.venue-count {
  font-family: var(--font-mono);
  color: var(--color-muted);
  font-size: var(--font-xs);
  font-variant-numeric: tabular-nums;
}

.venue-empty {
  margin: 0;
  color: var(--color-muted);
  font-size: var(--font-sm);
}

.venue-rows {
  display: flex;
  flex-direction: column;
  margin: 0;
  padding: 0;
  list-style: none;
  border-top: var(--border-width) solid var(--color-hairline);
}

.venue-row {
  display: flex;
  align-items: center;
  gap: var(--venue-row-gap);
  padding: var(--venue-row-padding);
  border-bottom: var(--border-width) solid var(--color-hairline);
  border-radius: 0;
  font-size: var(--font-md);
  cursor: grab;
  user-select: none;
  transition: background-color var(--motion-fast) ease;
}

.venue-row:last-child {
  border-bottom: none;
}

.venue-row:hover {
  background: var(--tint-row-hover);
}

.venue-row.dragging {
  opacity: v-bind('VENUE_LIST.draggingOpacity');
}

.venue-row.drag-over {
  background: v-bind('VENUE_LIST.dragOverBackground');
  box-shadow: inset var(--timeline-active-bar-width) 0 0 v-bind('VENUE_LIST.dragOverBorder');
}

.venue-row.hidden .venue-label,
.venue-row.hidden .venue-swatch {
  opacity: v-bind('VENUE_LIST.hiddenOpacity');
}

.venue-row.unavailable {
  cursor: not-allowed;
}

.venue-row.unavailable .drag-handle,
.venue-row.unavailable .venue-label,
.venue-row.unavailable .venue-swatch {
  opacity: v-bind('VENUE_LIST.unavailableOpacity');
}

.venue-row.unavailable .venue-swatch {
  filter: grayscale(1);
}

.drag-handle {
  color: var(--color-muted-dim);
  font-size: var(--font-sm);
  letter-spacing: var(--venue-handle-tracking);
}

.venue-toggle {
  margin: 0;
  accent-color: var(--color-bid);
  cursor: pointer;
}

.venue-swatch {
  display: inline-block;
  width: var(--venue-swatch-width);
  height: var(--venue-swatch-height);
  border-radius: var(--radius-xs);
  background: currentColor;
  flex: none;
}

.venue-label {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.low-data-badge,
.unavailable-badge {
  padding: var(--venue-badge-padding);
  border: var(--border-width) solid v-bind('VENUE_LIST.lowDataBadgeColor');
  border-radius: var(--radius-xs);
  color: v-bind('VENUE_LIST.lowDataBadgeColor');
  font-family: var(--font-mono);
  font-size: var(--font-xs);
  white-space: nowrap;
}

.unavailable-badge {
  border-color: v-bind('VENUE_LIST.unavailableColor');
  color: v-bind('VENUE_LIST.unavailableColor');
  font-style: italic;
}
</style>
