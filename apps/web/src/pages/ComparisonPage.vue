<script setup lang="ts">
import { onMounted } from 'vue'
import { useCompareStore } from '../stores/compare'
import { formatMid } from '../shared/compare'

const store = useCompareStore()

onMounted(() => {
  void store.load()
})
</script>

<template>
  <main class="compare-shell">
    <header class="compare-header">
      <a href="/" class="back-link">← Match depth</a>
      <h1 class="compare-title">{{ store.title || 'Comparison replay' }}</h1>
    </header>

    <p v-if="store.error" class="compare-error" role="alert">{{ store.error }}</p>

    <section v-if="store.loadingIndex || store.loadingMeta" class="compare-card">
      <p>Loading match metadata…</p>
    </section>

    <template v-else-if="store.meta">
      <section class="compare-card readout-row">
        <div>
          <span class="readout-label">Clock</span>
          <strong class="readout-value">{{ store.clockText }}</strong>
        </div>
        <div>
          <span class="readout-label">Time</span>
          <strong class="readout-value">{{ Math.round(store.currentSec) }} s</strong>
        </div>
        <div>
          <span class="readout-label">Outcome data</span>
          <strong class="readout-value">
            {{ store.loadingOutcomes ? 'Loading outcomes…' : 'All outcomes loaded' }}
          </strong>
        </div>
      </section>

      <section class="compare-card">
        <h2>Outcomes</h2>
        <ul class="plain-list">
          <li v-for="item in store.outcomeMids" :key="item.outcome">
            <button
              type="button"
              class="outcome-button"
              :class="{ active: store.outcome === item.outcome }"
              @click="store.setOutcome(item.outcome)"
            >
              {{ item.label }}
            </button>
            <span class="mid-value">
              {{ store.loadingByOutcome[item.outcome] ? 'Loading…' : formatMid(item.mid) }}
            </span>
          </li>
        </ul>
      </section>

      <section class="compare-card">
        <h2>Venues</h2>
        <ul class="plain-list">
          <li v-for="venue in store.venueMids" :key="venue.slug">
            <span>{{ venue.label }}</span>
            <span class="mid-value">{{ formatMid(venue.mid) }}</span>
          </li>
        </ul>
      </section>
    </template>
  </main>
</template>

<style scoped>
.compare-shell {
  min-height: 100vh;
  padding: 24px;
  background: var(--color-bg);
  color: var(--color-text);
}

.compare-header {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 12px;
  margin-bottom: 16px;
}

.back-link {
  color: var(--color-accent);
  font-size: var(--font-sm);
}

.compare-title {
  margin: 0;
  font-size: var(--font-title);
}

.compare-card {
  margin-bottom: 12px;
  padding: 12px 16px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius);
  background: var(--color-panel);
}

.compare-card h2 {
  margin: 0 0 8px;
  font-size: var(--font-base);
}

.readout-row {
  display: flex;
  flex-wrap: wrap;
  gap: 24px;
}

.readout-label {
  display: block;
  color: var(--color-muted);
  font-size: var(--font-xs);
}

.readout-value {
  font-family: var(--font-mono);
  font-size: var(--font-lg);
}

.plain-list {
  display: grid;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.plain-list li {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  font-size: var(--font-base);
}

.mid-value {
  font-family: var(--font-mono);
  color: var(--color-muted);
}

.outcome-button {
  padding: 2px 8px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--color-text);
  cursor: pointer;
}

.outcome-button.active {
  border-color: var(--color-accent);
  color: var(--color-text-strong);
}

.compare-error {
  padding: 8px 12px;
  border: 1px solid var(--color-ask);
  border-radius: var(--radius-sm);
  color: var(--color-ask);
}
</style>
