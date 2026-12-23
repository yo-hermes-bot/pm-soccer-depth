<script setup lang="ts">
import { computed } from 'vue'
import {
  COMPARE_SPEEDS,
  COMPARE_TIMELINE_LABELS,
  COMPARE_ZOOM_OPTIONS,
} from '../../shared/constants'
import { useCompareStore } from '../../stores/compare'
import CompareExport from '../compare-export/CompareExport.vue'

const store = useCompareStore()

const zoomLabel = (value: number): string =>
  value >= 60 && value % 60 === 0 ? `±${value / 60} min` : `±${value} s`

const playDisabled = computed(
  () => !store.meta || store.windowEnd <= store.windowStart,
)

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
    <div class="compare-controls" role="group" aria-label="Comparison controls">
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

      <CompareExport />
    </div>
  </div>
</template>

<style scoped>
.compare-topbar {
  min-width: 0;
}

.compare-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--playback-gap);
  padding: var(--playback-padding);
  border-bottom: var(--border-width) solid var(--color-hairline);
  background: var(--color-panel);
}

.playback-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-xs);
  min-width: 0;
}

.control-select {
  height: var(--control-height);
  padding: var(--playback-speed-padding);
  border: var(--border-width) solid var(--color-border);
  border-radius: var(--radius-sm);
  background: var(--color-panel-inset);
  color: var(--color-text);
  font-family: var(--font-mono);
  font-size: var(--font-sm);
  font-variant-numeric: tabular-nums;
  cursor: pointer;
  transition: border-color var(--motion-fast) ease;
}

.control-select:hover {
  border-color: var(--color-text);
}

.play-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: var(--play-button-size);
  height: var(--play-button-size);
  padding: 0;
  border: var(--border-width) solid var(--color-border);
  border-radius: var(--radius-pill);
  background: var(--color-panel-raised);
  color: var(--color-text-strong);
  font-family: var(--font-mono);
  font-size: var(--font-base);
  line-height: var(--leading-tight);
  cursor: pointer;
  transition:
    border-color var(--motion-fast) ease,
    background-color var(--motion-fast) ease;
}

.play-button:hover:not(:disabled) {
  border-color: var(--color-accent);
  background: var(--tint-active-row);
}

.play-button:disabled {
  opacity: var(--disabled-opacity);
  cursor: not-allowed;
}

.full-button {
  height: var(--control-height);
  padding: 0 var(--space-md);
  border: var(--border-width) solid var(--color-border);
  border-radius: var(--radius-sm);
  background: var(--color-panel-raised);
  color: var(--color-text);
  font-family: var(--font-mono);
  font-size: var(--font-sm);
  cursor: pointer;
  transition:
    border-color var(--motion-fast) ease,
    background-color var(--motion-fast) ease;
}

.full-button:hover {
  border-color: var(--color-accent);
  background: var(--tint-active-row);
}

.compare-clock {
  min-width: var(--playback-clock-min-width);
  text-align: right;
  font-family: var(--font-mono);
  font-size: var(--font-clock);
  font-weight: var(--weight-semibold);
  line-height: var(--leading-tight);
  letter-spacing: var(--tracking-tight);
  font-variant-numeric: tabular-nums;
  color: var(--color-text-strong);
  white-space: nowrap;
}

@media (max-width: 767px) {
  .compare-controls {
    gap: var(--space-xs);
  }
}
</style>
