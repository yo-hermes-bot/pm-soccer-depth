<script setup lang="ts">
import { computed } from 'vue'
import { LABELS } from './constants'
import type { GameMeta, Outcome } from './types'

const props = withDefaults(
  defineProps<{
    meta: GameMeta | null
    loadingMeta?: boolean
    outcome?: Outcome
    loadingBook?: boolean
    bookRowCount?: number | null
    currentSec?: number | null
  }>(),
  {
    loadingMeta: false,
    outcome: undefined,
    loadingBook: false,
    bookRowCount: null,
    currentSec: null,
  },
)

const meta = computed(() => props.meta)

function formatUtcTime(iso: string): string {
  return `${new Date(iso).toISOString().slice(11, 19)} UTC`
}

function formatNumber(value: number): string {
  return value.toLocaleString('en-US')
}

const utcNow = computed<string | null>(() => {
  const current = props.currentSec
  const start = meta.value?.window_start
  if (current == null || !start) return null
  const ms = Date.parse(start)
  if (!Number.isFinite(ms)) return null
  return formatUtcTime(new Date(ms + Math.round(current) * 1000).toISOString())
})
</script>

<template>
  <section class="match-meta">
    <p v-if="loadingMeta" class="muted">{{ LABELS.matchMetaLoading }}</p>
    <p v-else-if="!meta" class="muted">{{ LABELS.matchMetaEmpty }}</p>
    <template v-else>
      <div class="teams">
        <span class="team">{{ meta.home_team }}</span>
        <span class="score">{{ meta.final_score.home }} – {{ meta.final_score.away }}</span>
        <span class="team">{{ meta.away_team }}</span>
      </div>
      <dl class="details">
        <div>
          <dt>{{ LABELS.matchDate }}</dt>
          <dd>{{ meta.date }}</dd>
        </div>
        <div>
          <dt>{{ LABELS.matchKickoff }}</dt>
          <dd>{{ formatUtcTime(meta.kickoff) }}</dd>
        </div>
        <div>
          <dt>{{ LABELS.matchFullTime }}</dt>
          <dd>{{ formatUtcTime(meta.fulltime) }}</dd>
        </div>
        <div v-if="utcNow">
          <dt>{{ LABELS.matchUtcNow }}</dt>
          <dd>{{ utcNow }}</dd>
        </div>
        <div>
          <dt>{{ LABELS.matchId }}</dt>
          <dd>{{ meta.match_id }}</dd>
        </div>
      </dl>
      <p v-if="outcome && loadingBook" class="book-status">
        {{ LABELS.bookLoadingPrefix }} {{ outcome }} {{ LABELS.bookLoadingSuffix }}
      </p>
      <p v-else-if="outcome && bookRowCount != null" class="book-status">
        {{ outcome }} {{ LABELS.bookLoadedSuffix }}, {{ formatNumber(bookRowCount) }}
        {{ LABELS.rowsSuffix }}
      </p>
    </template>
  </section>
</template>

<style scoped>
.muted {
  margin: 0;
  color: var(--color-muted);
  font-size: var(--font-sm);
}

.teams {
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  align-items: center;
  gap: var(--space-sm);
}

.team {
  font-size: var(--font-md);
  font-weight: var(--weight-semibold);
  font-stretch: var(--font-stretch-condensed);
  line-height: var(--leading-snug);
  color: var(--color-text);
}

.teams .team:last-child {
  text-align: right;
}

.score {
  font-family: var(--font-mono);
  font-size: var(--font-score);
  font-weight: var(--weight-bold);
  font-variant-numeric: tabular-nums;
  line-height: var(--leading-tight);
  letter-spacing: var(--tracking-tight);
  color: var(--color-text-strong);
  white-space: nowrap;
}

.details {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--space-xs) var(--space-lg);
  margin: var(--space-md) 0 0;
  padding-top: var(--space-sm);
}

.details dt {
  font-size: var(--font-xs);
  letter-spacing: var(--tracking-normal);
  color: var(--color-muted);
}

.details dd {
  margin: var(--space-3xs) 0 0;
  font-family: var(--font-mono);
  font-size: var(--font-sm);
  font-variant-numeric: tabular-nums;
  color: var(--color-text);
}

.book-status {
  margin: var(--space-sm) 0 0;
  padding-top: var(--space-sm);
  font-size: var(--font-xs);
  font-variant-numeric: tabular-nums;
  color: var(--color-muted);
}
</style>
