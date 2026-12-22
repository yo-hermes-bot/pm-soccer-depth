<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, watch } from "vue";

import { MARKER_COLORS, PHASE_COLORS, SPEEDS } from "../../shared/constants";
import OutcomeToggle from "../outcome-toggle/OutcomeToggle.vue";
import { useGameStore } from "../../stores/game";
import { useDrillStore } from "../../stores/drill";
import { usePlaybackStore } from "../../stores/playback";
import type { EventMeta } from "../../shared/types";

const game = useGameStore();
const drill = useDrillStore();
const playback = usePlaybackStore();

const meta = computed(() => game.meta);
const nSeconds = computed(() => meta.value?.n_seconds ?? 0);
const maxT = computed(() => Math.max(nSeconds.value - 1, 0));

function phaseT(type: string): number | null {
  return (
    meta.value?.events.find((event) => event.type === type)?.t_sec ?? null
  );
}

const kickoffT = computed(() => phaseT("FIRST_HALF_START"));
const halfTimeT = computed(() => phaseT("FIRST_HALF_END"));
const secondHalfT = computed(() => phaseT("SECOND_HALF_START"));
const fullTimeT = computed(() => phaseT("SECOND_HALF_END"));

const rangeStart = computed(() => (drill.active ? drill.start : 0));
const rangeEnd = computed(() => (drill.active ? drill.end : maxT.value));

function pct(t: number): number {
  const span = rangeEnd.value - rangeStart.value;
  if (span <= 0) return 0;
  const clamped = Math.min(Math.max(t, rangeStart.value), rangeEnd.value);
  return ((clamped - rangeStart.value) / span) * 100;
}

interface Band {
  left: number;
  width: number;
  color: string;
  label: string;
}

const bands = computed<Band[]>(() => {
  const out: Band[] = [];
  const clamp = (t: number) => Math.min(Math.max(t, 0), maxT.value);
  if (kickoffT.value !== null && halfTimeT.value !== null) {
    out.push({
      left: pct(kickoffT.value),
      width: pct(clamp(halfTimeT.value)) - pct(kickoffT.value),
      color: PHASE_COLORS.firstHalf,
      label: "first half",
    });
  }
  if (halfTimeT.value !== null && secondHalfT.value !== null) {
    out.push({
      left: pct(halfTimeT.value),
      width: pct(clamp(secondHalfT.value)) - pct(halfTimeT.value),
      color: PHASE_COLORS.halfTime,
      label: "half-time",
    });
  }
  if (secondHalfT.value !== null && fullTimeT.value !== null) {
    out.push({
      left: pct(secondHalfT.value),
      width: pct(clamp(fullTimeT.value)) - pct(secondHalfT.value),
      color: PHASE_COLORS.secondHalf,
      label: "second half",
    });
  }
  return out;
});

interface Marker {
  t_sec: number;
  color: string;
  label: string;
  event: EventMeta;
}

const markers = computed<Marker[]>(() => {
  const events = meta.value?.events ?? [];
  return events
    .filter(
      (event) =>
        event.t_sec >= rangeStart.value &&
        event.t_sec <= rangeEnd.value &&
        (event.tag === "goals" || event.tag === "booking"),
    )
    .map((event) => ({
      t_sec: event.t_sec,
      color:
        event.type === "GOAL"
          ? MARKER_COLORS.goal
          : event.type === "RED_CARD"
            ? MARKER_COLORS.red
            : MARKER_COLORS.yellow,
      label: `${event.minute ?? "?"}' ${event.label}${
        event.team_name ? ` – ${event.team_name}` : ""
      }`,
      event,
    }));
});

const clock = computed(() => {
  if (!meta.value) return "";
  const t = playback.t;
  if (kickoffT.value === null || fullTimeT.value === null) return "";
  if (t < kickoffT.value) return "Pre-match";
  if (halfTimeT.value !== null && t < halfTimeT.value) {
    return `1H ${Math.floor((t - kickoffT.value) / 60)}'`;
  }
  if (secondHalfT.value !== null && t < secondHalfT.value) return "Half-time";
  if (t < fullTimeT.value) {
    const base = secondHalfT.value ?? kickoffT.value;
    return `2H ${45 + Math.floor((t - base) / 60)}'`;
  }
  return "Full-time";
});

let raf = 0;
let last = 0;

function step(now: number) {
  if (!playback.playing) return;
  const dt = (now - last) / 1000;
  last = now;
  playback.advance(dt * playback.speed);
  if (drill.active && playback.t >= drill.end) {
    playback.seek(drill.end);
    playback.pause();
  }
  raf = requestAnimationFrame(step);
}

watch(
  () => playback.playing,
  (playing) => {
    cancelAnimationFrame(raf);
    if (playing) {
      last = performance.now();
      raf = requestAnimationFrame(step);
    }
  },
);

function onKey(event: KeyboardEvent) {
  if (event.code !== "Space" || event.repeat) return;
  const target = event.target as HTMLElement | null;
  if (
    target &&
    ["INPUT", "SELECT", "TEXTAREA", "BUTTON"].includes(target.tagName)
  ) {
    return;
  }
  event.preventDefault();
  playback.toggle();
}

onMounted(() => window.addEventListener("keydown", onKey));
onBeforeUnmount(() => {
  window.removeEventListener("keydown", onKey);
  cancelAnimationFrame(raf);
});

function onSlide(event: Event) {
  playback.pause();
  playback.seek(Number((event.target as HTMLInputElement).value));
}

function onPlay() {
  if (drill.active && playback.t >= drill.end) playback.seek(drill.start);
  playback.toggle();
}
</script>

<template>
  <div class="playback">
    <button
      class="play"
      type="button"
      :aria-label="playback.playing ? 'Pause' : 'Play'"
      @click="onPlay()"
    >
      {{ playback.playing ? "❚❚" : "▶" }}
    </button>

    <label class="speed">
      <span class="sr-only">Playback speed</span>
      <select
        :value="playback.speed"
        @change="
          playback.setSpeed(
            Number(($event.target as HTMLSelectElement).value),
          )
        "
      >
        <option v-for="speed in SPEEDS" :key="speed" :value="speed">
          {{ speed }}×
        </option>
      </select>
    </label>

    <div class="timeline">
      <div class="bands" aria-hidden="true">
        <span
          v-for="band in bands"
          :key="band.label"
          class="band"
          :style="{
            left: band.left + '%',
            width: band.width + '%',
            background: band.color,
          }"
        />
      </div>
      <div class="markers" aria-hidden="true">
        <button
          v-for="(marker, i) in markers"
          :key="i"
          type="button"
          class="marker"
          :style="{ left: pct(marker.t_sec) + '%', '--marker': marker.color }"
          :title="marker.label"
          @click="drill.toggle(marker.event)"
        />
      </div>
      <input
        class="slider"
        type="range"
        :min="rangeStart"
        :max="rangeEnd"
        step="1"
        :value="Math.round(playback.t)"
        aria-label="Match time"
        @input="onSlide"
      />
    </div>

    <button
      v-if="drill.active"
      class="drill-chip"
      type="button"
      title="Exit drill-down"
      @click="drill.clear()"
    >
      × {{ drill.event?.minute }}' {{ drill.event?.label }}
    </button>

    <span class="clock">{{ clock }}</span>

    <OutcomeToggle />
  </div>
</template>

<style scoped>
.playback {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.6rem 0.9rem;
  background: var(--panel);
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
}

.play {
  width: 2.2rem;
  height: 2.2rem;
  border: none;
  border-radius: 50%;
  background: var(--fg);
  color: var(--bg);
  font-size: 0.8rem;
  cursor: pointer;
}

.speed select {
  padding: 0.35rem 0.5rem;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-sm);
  background: var(--input);
  color: inherit;
  font: inherit;
  font-size: 0.82rem;
}

.timeline {
  position: relative;
  flex: 1;
  height: 2.2rem;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
}

.bands {
  position: absolute;
  inset: 0 0 0.55rem;
}

.band {
  position: absolute;
  top: 0;
  bottom: 0;
  border-radius: 3px;
}

.markers {
  position: absolute;
  inset: 0 0 0.55rem;
  pointer-events: none;
}

.marker {
  position: absolute;
  top: 0;
  bottom: 0;
  width: 3px;
  transform: translateX(-1.5px);
  border: none;
  padding: 0;
  background: var(--marker);
  opacity: 0.85;
  cursor: pointer;
  pointer-events: auto;
}

.marker:hover {
  opacity: 1;
  width: 5px;
  transform: translateX(-2.5px);
}

.slider {
  width: 100%;
  margin: 0;
  appearance: none;
  background: transparent;
  cursor: pointer;
}

.slider::-webkit-slider-runnable-track {
  height: 4px;
  border-radius: 2px;
  background: var(--border-strong);
}

.slider::-webkit-slider-thumb {
  appearance: none;
  width: 12px;
  height: 12px;
  margin-top: -4px;
  border-radius: 50%;
  background: var(--fg);
}

.clock {
  font-family: var(--font-mono);
  min-width: 5.5rem;
  text-align: right;
  font-size: 0.8rem;
  font-variant-numeric: tabular-nums;
  opacity: 0.8;
}

.drill-chip {
  padding: 0.3rem 0.6rem;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-pill);
  background: var(--hover);
  color: inherit;
  font: inherit;
  font-size: 0.72rem;
  white-space: nowrap;
  cursor: pointer;
}

.drill-chip:hover {
  background: var(--selection);
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
}
</style>
