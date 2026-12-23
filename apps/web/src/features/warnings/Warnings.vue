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
      '--warn-item-text': WARNINGS.itemTextColor,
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
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: var(--warnings-row-gap) var(--warnings-column-gap);
  font-size: var(--warnings-font-size);
}

.warnings-heading {
  margin: 0;
  font-size: var(--warnings-font-size);
  font-weight: var(--weight-semibold);
  letter-spacing: var(--tracking-normal);
  color: var(--warn-text);
}

.warnings-list {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: var(--warnings-row-gap) var(--warnings-column-gap);
  margin: 0;
  padding: 0;
  list-style: none;
}

.warning-item {
  padding-left: var(--warnings-item-padding-left);
  border-left: var(--warnings-rule-width) solid var(--warn-border);
  color: var(--warn-item-text);
  line-height: var(--leading-snug);
  overflow-wrap: anywhere;
}
</style>
