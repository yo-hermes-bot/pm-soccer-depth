<script setup lang="ts">
import { computed } from "vue";

import { useGameStore } from "../../stores/game";

const store = useGameStore();
const meta = computed(() => store.meta);

function shortDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
}

function clock(iso: string): string {
  return new Date(iso).toLocaleTimeString(undefined, {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
    timeZoneName: "short",
  });
}
</script>

<template>
  <section v-if="meta" class="match-meta">
    <p class="fixture">
      <span>{{ meta.home_team }}</span>
      <span class="versus">v</span>
      <span>{{ meta.away_team }}</span>
    </p>
    <p class="score" :aria-label="`Final score ${meta.final_score.home} to ${meta.final_score.away}`">
      {{ meta.final_score.home }}<span class="dash">–</span>{{ meta.final_score.away }}
    </p>
    <dl class="details">
      <div>
        <dt>Date</dt>
        <dd>{{ shortDate(meta.kickoff) }}</dd>
      </div>
      <div>
        <dt>Kick-off</dt>
        <dd>{{ clock(meta.kickoff) }}</dd>
      </div>
    </dl>
  </section>
</template>

<style scoped>
.match-meta {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.fixture {
  margin: 0;
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
  font-size: 1.05rem;
  font-weight: 600;
  line-height: 1.3;
}

.versus {
  opacity: 0.45;
  font-weight: 400;
}

.score {
  font-family: var(--font-mono);
  margin: 0;
  font-size: 2rem;
  font-variant-numeric: tabular-nums;
  letter-spacing: -0.02em;
}

.dash {
  padding: 0 0.35rem;
  opacity: 0.45;
}

.details {
  margin: 0;
  display: flex;
  gap: 1.5rem;
}

.details div {
  display: flex;
  flex-direction: column;
  gap: 0.1rem;
}

dt {
  font-size: 0.68rem;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  opacity: 0.5;
}

dd {
  margin: 0;
  font-size: 0.9rem;
  font-variant-numeric: tabular-nums;
}
</style>
