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
  margin-bottom: 10px;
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

.playback-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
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
  .compare-controls {
    gap: 6px 8px;
  }
}
</style>
