<script setup lang="ts">
import type { ChartHoverItem } from './chartHover'

defineProps<{
  timeLabel: string
  items: ChartHoverItem[]
  positionStyle: Record<string, string>
}>()
</script>

<template>
  <div
    class="chart-hover-readout"
    data-chart-hover
    aria-hidden="true"
    :style="positionStyle"
  >
    <div class="hover-time">{{ timeLabel }}</div>
    <div v-for="item in items" :key="item.key" class="hover-row">
      <span
        v-if="item.color"
        class="hover-key"
        :style="{ background: item.color }"
      />
      <span class="hover-label">{{ item.label }}</span>
      <span class="hover-value">{{ item.value }}</span>
    </div>
  </div>
</template>

<style scoped>
.chart-hover-readout {
  position: absolute;
  z-index: 2;
  padding: var(--space-2xs) var(--space-xs);
  border: var(--border-width) solid var(--color-border);
  border-radius: var(--radius-sm);
  background: var(--color-panel);
  color: var(--color-text);
  font-size: var(--font-xs);
  line-height: var(--leading-tight);
  pointer-events: none;
}

.hover-time {
  margin-bottom: var(--space-2xs);
  font-family: var(--font-mono);
  font-weight: var(--weight-medium);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.hover-row {
  display: flex;
  align-items: center;
  gap: var(--space-2xs);
}

.hover-key {
  flex: 0 0 auto;
  width: 8px;
  height: 3px;
  border-radius: var(--radius-xs);
}

.hover-label {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  color: var(--color-muted);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.hover-value {
  flex: 0 0 auto;
  font-family: var(--font-mono);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
</style>
