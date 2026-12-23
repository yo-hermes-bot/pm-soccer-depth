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
  margin-bottom: 10px;
  padding: 8px 10px 10px;
  border: var(--border-width) solid var(--color-border);
  border-radius: var(--radius);
  background: var(--color-panel);
}
</style>
