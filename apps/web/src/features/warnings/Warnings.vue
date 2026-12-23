<script setup lang="ts">
import { computed } from 'vue'
import { WARNINGS } from '../../shared/constants'
import { useGameStore } from '../../stores/game'

const gameStore = useGameStore()

const warnings = computed<string[]>(() => {
  const meta = gameStore.meta
  if (!meta) return []

  const outcome = gameStore.outcome
  const seen = new Set<string>()
  const result: string[] = []

  const add = (message: string): void => {
    if (seen.has(message)) return
    seen.add(message)
    result.push(message)
  }

  for (const warning of meta.warnings) {
    const match = warning.match(/^(.*): (home|draw|away) market not ingested$/)
    if (match && match[2] !== outcome) continue
    add(warning)
  }

  for (const venue of meta.venues) {
    if (venue.slug === 'all') continue
    const instrument = venue.instruments[outcome]
    const hasData = typeof instrument === 'string' && instrument.length > 0
    if (!hasData) {
      add(`${venue.slug}: ${outcome} market not ingested`)
    }
  }

  return result
})
</script>

<template>
  <section
    v-if="warnings.length > 0"
    class="warnings"
    aria-label="Warnings"
    :style="{
      '--warn-border': WARNINGS.borderColor,
      '--warn-bg': WARNINGS.backgroundColor,
      '--warn-text': WARNINGS.textColor,
    }"
  >
    <h2 class="warnings-heading">{{ WARNINGS.heading }}</h2>
    <ul class="warnings-list">
      <li v-for="warning in warnings" :key="warning" class="warning-item">{{ warning }}</li>
    </ul>
  </section>
</template>

<style scoped>
.warnings {
  padding: 0.55rem 0.65rem;
  border: 1px solid var(--warn-border);
  border-radius: var(--radius);
  background: var(--warn-bg);
  color: var(--warn-text);
}

.warnings-heading {
  margin: 0 0 0.3rem;
  font-size: 0.7rem;
  font-weight: 600;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.warnings-list {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
  margin: 0;
  padding-left: 1rem;
  font-size: 0.72rem;
  line-height: 1.35;
}

.warning-item {
  overflow-wrap: anywhere;
}
</style>
