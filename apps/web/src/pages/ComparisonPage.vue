<script setup lang="ts">
import { onBeforeUnmount, onMounted } from 'vue'
import {
  APP_TAGLINE,
  COMPARE_TIMELINE_LABELS,
  COMPARE_VENUE_COLORS,
  FOOTER_NOTE,
} from '../shared/constants'
import { formatMid } from '../shared/compare'
import { useCompareStore } from '../stores/compare'
import CompareGameSelect from '../features/compare-game-select/CompareGameSelect.vue'
import CompareTopbar from '../features/compare-topbar/CompareTopbar.vue'
import CompareTimeline from '../features/compare-timeline/CompareTimeline.vue'
import CompareEvents from '../features/compare-events/CompareEvents.vue'
import CompareBooks from '../features/compare-books/CompareBooks.vue'
import CompareHeatmap from '../features/compare-heatmap/CompareHeatmap.vue'
import CompareCharts from '../features/compare-charts/CompareCharts.vue'

const store = useCompareStore()

function onVenueChange(side: 'a' | 'b', event: Event): void {
  const target = event.target as HTMLSelectElement
  store.setVenue(side, target.value)
}

onMounted(() => {
  void store.load()
})

onBeforeUnmount(() => {
  store.pause()
})
</script>

<template>
  <main class="app-shell compare-shell">
    <aside class="left-pane">
      <header class="brand">
        <span class="brand-kicker">Comparison</span>
        <h1 class="app-title">{{ store.title || 'Comparison replay' }}</h1>
        <p class="tagline">{{ APP_TAGLINE }}</p>
        <a href="/" class="compare-link">← Match depth</a>
      </header>

      <p v-if="store.error" class="error" role="alert">{{ store.error }}</p>

      <div class="rail-section">
        <CompareGameSelect />
      </div>

      <div class="rail-section">
        <h2 class="section-title">Outcome</h2>
        <div class="outcome-controls" role="group" aria-label="Outcome">
          <button
            v-for="item in store.outcomeMids"
            :key="item.outcome"
            type="button"
            class="outcome-button"
            :class="{ active: store.outcome === item.outcome }"
            :data-outcome="item.outcome"
            :aria-pressed="store.outcome === item.outcome"
            @click="store.setOutcome(item.outcome)"
          >
            <span class="outcome-label">{{ item.label }}</span>
            <span class="outcome-mid">
              {{
                store.loadingByOutcome[item.outcome] ? 'Loading…' : formatMid(item.mid)
              }}
            </span>
          </button>
        </div>
      </div>

      <div class="rail-section">
        <h2 class="section-title">Venues</h2>
        <div class="venue-controls">
          <label class="venue-select">
            <span class="venue-tag" :style="{ color: COMPARE_VENUE_COLORS.a }">A</span>
            <select
              :value="store.venueA"
              :aria-label="COMPARE_TIMELINE_LABELS.venueA"
              @change="onVenueChange('a', $event)"
            >
              <option
                v-for="venue in store.venues"
                :key="`a-${venue.slug}`"
                :value="venue.slug"
              >
                {{ venue.label }}
              </option>
            </select>
          </label>
          <label class="venue-select">
            <span class="venue-tag" :style="{ color: COMPARE_VENUE_COLORS.b }">B</span>
            <select
              :value="store.venueB"
              :aria-label="COMPARE_TIMELINE_LABELS.venueB"
              @change="onVenueChange('b', $event)"
            >
              <option
                v-for="venue in store.venues"
                :key="`b-${venue.slug}`"
                :value="venue.slug"
              >
                {{ venue.label }}
              </option>
            </select>
          </label>
        </div>
      </div>

      <div v-if="store.meta" class="rail-section">
        <CompareEvents />
      </div>
    </aside>

    <section class="right-pane">
      <CompareTopbar />

      <section
        v-if="store.loadingIndex || store.loadingMeta || store.loadingOutcomes"
        class="compare-loading"
      >
        <p>Loading match data…</p>
      </section>

      <template v-else-if="store.meta">
        <CompareTimeline />
        <CompareBooks />
        <CompareHeatmap />
        <CompareCharts />
      </template>
    </section>

    <footer class="notes-band">
      <span class="notes-static">{{ FOOTER_NOTE }}</span>
    </footer>
  </main>
</template>

<style scoped>
.compare-shell {
  font-variant-numeric: tabular-nums;
  --timeline-phase-first-half: #14b8a6;
  --timeline-phase-half-time: var(--color-chart-mid);
  --timeline-phase-second-half: var(--color-ask);
}

.brand-kicker {
  font-family: var(--font-mono);
  font-size: var(--font-xs);
  letter-spacing: var(--tracking-wide);
  text-transform: uppercase;
  color: var(--color-muted);
}

.section-title {
  margin: 0 0 var(--space-sm);
  font-family: var(--font-family);
  font-size: var(--font-md);
  font-weight: var(--weight-semibold);
  letter-spacing: var(--tracking-normal);
  color: var(--color-text);
}

.outcome-controls {
  display: flex;
  flex-direction: column;
  border-top: var(--border-width) solid var(--color-hairline);
}

.outcome-button {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-sm);
  width: 100%;
  padding: var(--space-sm);
  border: none;
  border-bottom: var(--border-width) solid var(--color-hairline);
  border-left: var(--accent-bar-width) solid transparent;
  border-radius: 0;
  background: transparent;
  color: var(--color-text);
  font-family: var(--font-family);
  font-size: var(--font-base);
  text-align: left;
  cursor: pointer;
  transition:
    background-color var(--motion-fast) ease,
    border-color var(--motion-fast) ease;
}

.outcome-button:last-child {
  border-bottom: none;
}

.outcome-button:hover {
  background: var(--tint-row-hover);
}

.outcome-button.active {
  border-left-color: var(--color-accent);
  background: var(--tint-active-row);
}

.outcome-label {
  font-weight: var(--weight-medium);
  line-height: var(--leading-snug);
}

.outcome-mid {
  font-family: var(--font-mono);
  font-size: var(--font-xs);
  font-variant-numeric: tabular-nums;
  color: var(--color-muted);
  white-space: nowrap;
}

.outcome-button.active .outcome-mid {
  color: var(--color-text);
}

.venue-controls {
  display: flex;
  flex-direction: column;
  gap: var(--space-sm);
}

.venue-select {
  display: flex;
  align-items: center;
  gap: var(--space-sm);
  min-width: 0;
}

.venue-tag {
  flex: 0 0 auto;
  font-family: var(--font-mono);
  font-size: var(--font-sm);
  font-weight: var(--weight-bold);
}

.venue-select select {
  flex: 1;
  min-width: 0;
  height: var(--control-height);
  padding: 0 var(--space-xs);
  border: var(--border-width) solid var(--color-border);
  border-radius: var(--radius-sm);
  background: var(--color-panel-inset);
  color: var(--color-text);
  font-family: var(--font-mono);
  font-size: var(--font-sm);
  cursor: pointer;
  transition: border-color var(--motion-fast) ease;
}

.venue-select select:hover {
  border-color: var(--color-text);
}

.compare-loading {
  padding: var(--space-md) var(--space-lg);
}

.compare-loading p {
  margin: 0;
  color: var(--color-muted);
  font-family: var(--font-mono);
  font-size: var(--font-sm);
}
</style>
