<script setup lang="ts">
import { computed } from "vue";

import type { EventMeta } from "../../shared/types";
import { useDrillStore } from "../../stores/drill";
import { useGameStore } from "../../stores/game";
import { usePlaybackStore } from "../../stores/playback";

const game = useGameStore();
const drill = useDrillStore();
const playback = usePlaybackStore();

const events = computed(() =>
  (game.meta?.events ?? []).filter((event) => event.t_sec >= 0),
);

function sameEvent(a: EventMeta | null, b: EventMeta): boolean {
  return !!a && a.ts_iso === b.ts_iso && a.type === b.type;
}

function dotColor(event: EventMeta): string {
  if (event.type === "GOAL") return "var(--aggregate)";
  if (event.type === "RED_CARD") return "var(--danger)";
  if (event.type === "YELLOW_CARD") return "var(--warn)";
  if (event.tag === "phase") return "rgba(230, 230, 230, 0.4)";
  return "rgba(230, 230, 230, 0.25)";
}
</script>

<template>
  <details class="timeline" open>
    <summary>
      Timeline
      <span class="count">{{ events.length }}</span>
    </summary>
    <ol>
      <li v-for="(event, index) in events" :key="index">
        <button
          type="button"
          :class="{
            selected: sameEvent(drill.event, event),
            played: event.t_sec <= playback.t,
          }"
          @click="drill.toggle(event)"
        >
          <span class="dot" :style="{ background: dotColor(event) }" />
          <span class="minute">{{ event.minute }}'</span>
          <span class="label">{{ event.label }}</span>
          <span v-if="event.team_name" class="team">{{ event.team_name }}</span>
        </button>
      </li>
    </ol>
  </details>
</template>

<style scoped>
.timeline summary {
  display: flex;
  align-items: baseline;
  gap: 0.4rem;
  font-size: 0.72rem;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  opacity: 0.75;
  cursor: pointer;
  list-style: none;
}

.timeline summary::-webkit-details-marker {
  display: none;
}

.timeline summary::before {
  content: "▸";
  transition: transform 120ms ease;
}

.timeline[open] summary::before {
  transform: rotate(90deg);
}

.count {
  opacity: 0.6;
  letter-spacing: 0;
}

ol {
  list-style: none;
  margin: 0.5rem 0 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  max-height: 22rem;
  overflow-y: auto;
}

button {
  width: 100%;
  display: grid;
  grid-template-columns: 0.5rem 2.2rem 1fr;
  align-items: baseline;
  gap: 0.45rem;
  padding: 0.3rem 0.4rem;
  border: none;
  border-radius: var(--radius-sm);
  background: transparent;
  color: inherit;
  font: inherit;
  font-size: 0.76rem;
  text-align: left;
  cursor: pointer;
}

button:hover {
  background: var(--hover);
}

button.selected {
  background: var(--selection);
  outline: 1px solid var(--border-strong);
}

button.played {
  background: var(--played);
  box-shadow: inset 2px 0 0 var(--played-edge);
}

button.played .minute {
  opacity: 1;
  color: var(--played-text);
}

.dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  align-self: center;
}

.minute {
  font-family: var(--font-mono);
  font-variant-numeric: tabular-nums;
  opacity: 0.6;
}

.label {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.team {
  grid-column: 3;
  font-size: 0.68rem;
  opacity: 0.5;
}
</style>
