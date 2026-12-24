<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted } from 'vue'
import {
  COMPARE_SPEEDS,
  COMPARE_TIMELINE_LABELS,
  COMPARE_ZOOM_OPTIONS,
} from '../../shared/constants'
import DropdownSelect from '../../shared/DropdownSelect.vue'
import { handlePlaybackSpaceKeydown } from '../../shared/playbackKeys'
import { useCompareStore } from '../../stores/compare'
import CompareExport from '../compare-export/CompareExport.vue'

const store = useCompareStore()

const zoomLabel = (value: number): string =>
  value >= 60 && value % 60 === 0 ? `±${value / 60} min` : `±${value} s`

const speedOptions: Array<{ value: number; label: string }> = COMPARE_SPEEDS.map((value) => ({
  value,
  label: `${value}×`,
}))
const zoomOptions: Array<{ value: number; label: string }> = COMPARE_ZOOM_OPTIONS.map(
  (value) => ({ value, label: zoomLabel(value) }),
)

const playDisabled = computed(
  () => !store.meta || store.windowEnd <= store.windowStart,
)

function onKeydown(event: KeyboardEvent): void {
  handlePlaybackSpaceKeydown(event, () => store.togglePlay())
}

onMounted(() => {
  window.addEventListener('keydown', onKeydown)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
})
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

        <DropdownSelect
          :modelValue="store.speed"
          :options="speedOptions"
          :ariaLabel="COMPARE_TIMELINE_LABELS.speedAria"
          @update:modelValue="store.setSpeed"
        />

        <DropdownSelect
          :modelValue="store.zoomSec"
          :options="zoomOptions"
          :ariaLabel="COMPARE_TIMELINE_LABELS.zoomAria"
          @update:modelValue="store.zoomSec = $event"
        />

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
