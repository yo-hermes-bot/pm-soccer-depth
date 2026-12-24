<script setup lang="ts">
import {
  COMPARE_TIMELINE_LABELS,
  COMPARE_ZOOM_OPTIONS,
} from '../../shared/constants'
import DropdownSelect from '../../shared/DropdownSelect.vue'
import { useCompareStore } from '../../stores/compare'
import CompareExport from '../compare-export/CompareExport.vue'
import WindowSlider from '../compare-timeline/WindowSlider.vue'

const store = useCompareStore()

const zoomLabel = (value: number): string =>
  value >= 60 && value % 60 === 0 ? `±${value / 60} min` : `±${value} s`

const zoomOptions: Array<{ value: number; label: string }> = COMPARE_ZOOM_OPTIONS.map(
  (value) => ({ value, label: zoomLabel(value) }),
)
</script>

<template>
  <section class="compare-tools" aria-label="Comparison tools">
    <DropdownSelect
      :modelValue="store.zoomSec"
      :options="zoomOptions"
      :ariaLabel="COMPARE_TIMELINE_LABELS.zoomAria"
      @update:modelValue="store.zoomSec = $event"
    />

    <button type="button" class="full-button" @click="store.fullMatch()">
      {{ COMPARE_TIMELINE_LABELS.fullMatch }}
    </button>

    <WindowSlider class="compare-window" />

    <CompareExport />
  </section>
</template>

<style scoped>
.compare-tools {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--playback-gap);
  min-width: 0;
  padding: var(--playback-padding);
  border-bottom: var(--border-width) solid var(--color-hairline);
  background: var(--color-panel);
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

.compare-window {
  flex: 1 1 20rem;
  min-width: 0;
}

@media (max-width: 767px) {
  .compare-tools {
    gap: var(--space-xs);
  }
}
</style>
