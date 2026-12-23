<script setup lang="ts">
import { computed } from 'vue'
import { useGameStore } from '../../stores/game'

const store = useGameStore()

const meta = computed(() => store.meta)

function formatUtcTime(iso: string): string {
  return `${new Date(iso).toISOString().slice(11, 19)} UTC`
}

function formatNumber(value: number): string {
  return value.toLocaleString('en-US')
}
</script>

<template>
  <section class="match-meta">
    <p v-if="store.loadingMeta" class="muted">Loading match metadata…</p>
    <p v-else-if="!meta" class="muted">Select a game to view match details.</p>
    <template v-else>
      <div class="teams">
        <span class="team">{{ meta.home_team }}</span>
        <span class="score">{{ meta.final_score.home }} – {{ meta.final_score.away }}</span>
        <span class="team">{{ meta.away_team }}</span>
      </div>
      <dl class="details">
        <div>
          <dt>Date</dt>
          <dd>{{ meta.date }}</dd>
        </div>
        <div>
          <dt>Kickoff</dt>
          <dd>{{ formatUtcTime(meta.kickoff) }}</dd>
        </div>
        <div>
          <dt>Full time</dt>
          <dd>{{ formatUtcTime(meta.fulltime) }}</dd>
        </div>
        <div>
          <dt>Match ID</dt>
          <dd>{{ meta.match_id }}</dd>
        </div>
      </dl>
      <p v-if="store.loadingBook" class="book-status">Loading {{ store.outcome }} book…</p>
      <p v-else-if="store.book" class="book-status">
        {{ store.outcome }} book loaded · {{ formatNumber(store.book.rowCount) }} rows
      </p>
    </template>
  </section>
</template>

<style scoped>
.match-meta {
  padding: var(--space-xl);
  border: var(--border-width) solid var(--color-border);
  border-radius: var(--radius);
  background: var(--color-panel);
}

.muted {
  margin: 0;
  color: var(--color-muted);
  font-size: var(--font-base);
}

.teams {
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  align-items: center;
  gap: var(--space-sm);
  font-weight: var(--weight-semibold);
}

.teams .team:last-child {
  text-align: right;
}

.score {
  padding: var(--space-3xs) var(--space-sm);
  border-radius: var(--radius-sm);
  background: var(--color-grid);
  font-variant-numeric: tabular-nums;
}

.details {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--space-sm) var(--space-lg);
  margin: var(--space-xl) 0 0;
}

.details dt {
  font-size: var(--font-sm);
  letter-spacing: var(--tracking-wide);
  text-transform: uppercase;
  color: var(--color-muted);
}

.details dd {
  margin: var(--space-3xs) 0 0;
  font-size: var(--font-lg);
  font-variant-numeric: tabular-nums;
}

.book-status {
  margin: var(--space-lg) 0 0;
  padding-top: var(--space-md);
  border-top: var(--border-width) solid var(--color-border);
  font-size: var(--font-md);
  color: var(--color-muted);
}
</style>
