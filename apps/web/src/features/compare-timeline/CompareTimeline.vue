<script setup lang="ts">
import WindowSlider from './WindowSlider.vue'
import ScrubberTimeline from './ScrubberTimeline.vue'
</script>

<template>
  <section class="compare-timeline" aria-label="Comparison timeline">
    <WindowSlider />
    <ScrubberTimeline />
  </section>
</template>

<style scoped>
.compare-timeline {
  position: sticky;
  top: 0;
  z-index: var(--timeline-slider-sticky-z-index);
  min-width: 0;
  padding: var(--space-md) var(--space-lg);
  border-bottom: var(--border-width) solid var(--color-hairline);
  background: var(--color-panel);
}
</style>
