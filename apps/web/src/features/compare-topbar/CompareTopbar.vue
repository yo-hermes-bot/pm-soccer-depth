<script setup lang="ts">
import { computed } from 'vue'
import {
  COMPARE_SPEEDS,
  COMPARE_TIMELINE_LABELS,
  COMPARE_ZOOM_OPTIONS,
} from '../../shared/constants'
import { formatMid } from '../../shared/compare'
import { useCompareStore } from '../../stores/compare'
import CompareExport from '../compare-export/CompareExport.vue'

const store = useCompareStore()

const zoomLabel = (value: number): string =>
  value >= 60 && value % 60 === 0 ? `±${value / 60} min` : `±${value} s`

const playDisabled = computed(
  () => !store.meta || store.windowEnd <= store.windowStart,
)

function onVenueChange(side: 'a' | 'b', event: Event): void {
  const target = event.target as HTMLSelectElement
  store.setVenue(side, target.value)
}

function onSpeedChange(event: Event): void {
  const target = event.target as HTMLSelectElement
  store.setSpeed(Number(target.value))
}

function onZoomChange(event: Event): void {
  const target = event.target as HTMLSelectElement
  store.zoomSec = Number(target.value)
}
</script>

<template>
  <div class="compare-topbar">
    <header class="compare-title-row">
      <a href="/" class="back-link">← Match depth</a>
      <h1 class="compare-title">{{ store.title || 'Comparison replay' }}</h1>
      <CompareExport />
    </header>

    <div class="compare-controls" role="group" aria-label="Comparison controls">
      <div class="venue-controls">
        <label class="venue-select">
          <span class="venue-tag" :style="{ color: 'var(--compare-a)' }">A</span>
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
          <span class="venue-tag" :style="{ color: 'var(--compare-b)' }">B</span>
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
          <span>{{ item.label }}</span>
          <span class="outcome-mid">
            {{
              store.loadingByOutcome[item.outcome] ? 'Loading…' : formatMid(item.mid)
            }}
          </span>
        </button>
      </div>

      <div class="playback-controls">
        <button
          type="button"
          class="play-button"
          :aria-label="store.playing ? COMPARE_TIMELINE_LABELS.pauseAria : COMPARE_TIMELINE_LABELS.playAria"
          :title="store.playing ? 'Pause' : 'Play'"
          :disabled="playDisabled"
          @click="store.togglePlay()"
        >
          {{ store.playing ? '⏸' : '▶' }}
        </button>

        <select
          class="control-select"
          :value="store.speed"
          :aria-label="COMPARE_TIMELINE_LABELS.speedAria"
          @change="onSpeedChange"
        >
          <option v-for="value in COMPARE_SPEEDS" :key="value" :value="value">
            {{ value }}×
          </option>
        </select>

        <select
          class="control-select"
          :value="store.zoomSec"
          :aria-label="COMPARE_TIMELINE_LABELS.zoomAria"
          @change="onZoomChange"
        >
          <option v-for="value in COMPARE_ZOOM_OPTIONS" :key="value" :value="value">
            {{ zoomLabel(value) }}
          </option>
        </select>

        <button type="button" class="full-button" @click="store.fullMatch()">
          {{ COMPARE_TIMELINE_LABELS.fullMatch }}
        </button>

        <b class="compare-clock">{{ store.clockText }}</b>
      </div>
    </div>
  </div>
</template>

<style scoped>
.compare-topbar {
  margin-bottom: 10px;
}

.compare-title-row {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 10px;
  padding: 2px 2px 8px;
}

.back-link {
  color: var(--color-accent);
  font-family: var(--font-mono);
  font-size: 11px;
  text-decoration: none;
}

.back-link:hover {
  text-decoration: underline;
}

.compare-title {
  margin: 0;
  font-family: var(--font-heading);
  font-size: 18px;
  font-weight: 600;
  color: var(--color-text-strong);
}

.compare-controls {
  position: sticky;
  top: env(safe-area-inset-top, 0);
  z-index: 20;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 12px;
  padding: 8px 10px;
  border: var(--border-width) solid var(--color-border);
  border-radius: var(--radius);
  background: var(--color-panel);
}

.venue-controls,
.outcome-controls,
.playback-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.outcome-controls {
  margin-left: auto;
}

.venue-select {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.venue-tag {
  font-family: var(--font-mono);
  font-size: 12px;
  font-weight: var(--weight-bold);
}

select {
  height: 30px;
  padding: 0 8px;
  border: var(--border-width) solid var(--color-border);
  border-radius: var(--radius-sm);
  background: var(--color-bg);
  color: var(--color-text);
  font-family: var(--font-mono);
  font-size: 11px;
  cursor: pointer;
}

.outcome-button {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 9px;
  border: var(--border-width) solid transparent;
  border-radius: var(--radius-sm);
  background: color-mix(in srgb, var(--color-text) 7%, transparent);
  color: var(--color-text);
  font-family: var(--font-mono);
  font-size: 11px;
  cursor: pointer;
}

.outcome-button.active {
  border-color: transparent;
  background: var(--color-accent);
  color: var(--compare-on-accent);
}

.outcome-mid {
  font-family: var(--font-mono);
  color: var(--color-muted);
  font-variant-numeric: tabular-nums;
}

.outcome-button.active .outcome-mid {
  color: inherit;
}

.play-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 30px;
  padding: 0;
  border: var(--border-width) solid transparent;
  border-radius: var(--radius-sm);
  background: color-mix(in srgb, var(--color-text) 7%, transparent);
  color: var(--color-text-strong);
  font-family: var(--font-mono);
  cursor: pointer;
}

.play-button:disabled {
  opacity: var(--disabled-opacity);
  cursor: not-allowed;
}

.full-button {
  height: 30px;
  padding: 0 9px;
  border: var(--border-width) solid transparent;
  border-radius: var(--radius-sm);
  background: color-mix(in srgb, var(--color-text) 7%, transparent);
  color: var(--color-text);
  font-family: var(--font-mono);
  font-size: 11px;
  cursor: pointer;
}

.compare-clock {
  min-width: 82px;
  text-align: right;
  font-family: var(--font-mono);
  font-size: 14px;
  font-variant-numeric: tabular-nums;
  color: var(--color-text-strong);
}

@media (max-width: 767px) {
  .outcome-controls {
    margin-left: 0;
  }

  .compare-controls {
    gap: 6px 8px;
  }
}
</style>
