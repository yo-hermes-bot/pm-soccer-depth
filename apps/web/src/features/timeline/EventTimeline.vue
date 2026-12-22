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
  if (event.type === "GOAL") return "#FFFFFF";
  if (event.type === "RED_CARD") return "#EF5350";
  if (event.type === "YELLOW_CARD") return "#F0C808";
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
  border-radius: 6px;
  background: transparent;
  color: inherit;
  font: inherit;
  font-size: 0.76rem;
  text-align: left;
  cursor: pointer;
}

button:hover {
  background: rgba(230, 230, 230, 0.06);
}

button.selected {
  background: rgba(230, 230, 230, 0.12);
  outline: 1px solid rgba(230, 230, 230, 0.18);
}

button.played {
  background: rgba(38, 166, 154, 0.07);
  box-shadow: inset 2px 0 0 rgba(38, 166, 154, 0.55);
}

button.played .minute {
  opacity: 1;
  color: #7fd4c8;
}

.dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  align-self: center;
}

.minute {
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
