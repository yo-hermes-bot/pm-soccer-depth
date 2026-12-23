<script setup lang="ts">
import WindowSlider from './WindowSlider.vue'
import ScrubberTimeline from './ScrubberTimeline.vue'
</script>

<template>
  <section class="compare-timeline card" aria-label="Comparison timeline">
    <WindowSlider />
    <ScrubberTimeline />
  </section>
</template>

<style scoped>
.compare-timeline {
  margin-bottom: 12px;
  padding: 10px 16px 12px;
  border: var(--border-width) solid var(--color-border);
  border-radius: var(--radius);
  background: var(--color-panel);
}
</style>
