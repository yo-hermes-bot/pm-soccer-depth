<script setup lang="ts">
import { scaleLinear } from "d3";
import { computed, onBeforeUnmount, onMounted, ref } from "vue";

import { extentOf, pathOf, sampleSegments, type WalkPoint } from "../../charts/walk";
import { CHART, VENUE_COLORS, WALK_METRICS, type WalkMetric } from "../../shared/constants";
import { useDataStore } from "../../stores/data";
import { useDrillStore } from "../../stores/drill";
import { useFiltersStore } from "../../stores/filters";
import { useGameStore } from "../../stores/game";
import { usePlaybackStore } from "../../stores/playback";

const game = useGameStore();
const data = useDataStore();
const drill = useDrillStore();
const filters = useFiltersStore();
const playback = usePlaybackStore();

const host = ref<HTMLElement | null>(null);
const width = ref(900);

const GAP = CHART.walkGap;
const CHART_H = CHART.walkHeight;
const PAD = CHART.walkPad;

let observer: ResizeObserver | null = null;
onMounted(() => {
  if (!host.value) return;
  observer = new ResizeObserver((entries) => {
    width.value = Math.max(entries[0].contentRect.width, 320);
  });
  observer.observe(host.value);
});
onBeforeUnmount(() => observer?.disconnect());

const cardWidth = computed(() => Math.max((width.value - 2 * GAP) / 3, 180));
const nSeconds = computed(() => game.meta?.n_seconds ?? 0);

const range = computed<[number, number]>(() =>
  drill.active ? [drill.start, drill.end] : [0, Math.max(nSeconds.value - 1, 1)],
);

const venues = computed(() => filters.visibleVenues);

const step = computed(() =>
  Math.max(
    1,
    Math.ceil((range.value[1] - range.value[0]) / CHART.walkSamples),
  ),
);

const x = computed(() =>
  scaleLinear()
    .domain([range.value[0], Math.max(range.value[1], range.value[0] + 1)])
    .range([PAD.left, cardWidth.value - PAD.right]),
);

interface WalkLine {
  key: string;
  color: string;
  dashed: boolean;
  path: string;
  segments: WalkPoint[][];
}

interface WalkChart {
  metric: WalkMetric;
  lines: WalkLine[];
  y: (value: number) => number;
  zero: number | null;
}

const charts = computed<WalkChart[]>(() =>
  WALK_METRICS.map((metric) => {
    const showAggregate =
      metric.group === "liquidity" || metric.group === "price";
    const lines: WalkLine[] = venues.value
      .filter((venue) => venue.slug !== "all" || showAggregate)
      .map((venue) => {
        const column = data.byVenue[venue.index] ?? [];
        const segments = sampleSegments(
          column,
          metric.key,
          step.value,
          range.value[0],
          range.value[1] + 1,
        );
        return {
          key: venue.slug,
          color: VENUE_COLORS[venue.slug] ?? "#888",
          dashed: venue.slug === "all",
          segments,
          path: "",
        };
      });

    const values = lines.flatMap((line) => extentOf(line.segments) ?? []);
    let lo = values.length ? Math.min(...values) : 0;
    let hi = values.length ? Math.max(...values) : 1;
    if (metric.group !== "price" && metric.group !== "liquidity") {
      lo = Math.min(lo, 0);
      hi = Math.max(hi, 0);
    }
    if (lo === hi) {
      lo -= 0.5;
      hi += 0.5;
    }
    const y = scaleLinear()
      .domain([lo, hi])
      .range([CHART_H - PAD.bottom, PAD.top])
      .clamp(true);

    for (const line of lines) {
      line.path = pathOf(line.segments, (t) => x.value(t), (v) => y(v));
    }

    return {
      metric,
      lines,
      y,
      zero: lo <= 0 && hi >= 0 ? y(0) : null,
    };
  }),
);

const clipWidth = computed(() => x.value(playback.t));

interface Head {
  key: string;
  color: string;
  cx: number;
  cy: number;
  value: number | null;
}

const heads = computed<Record<string, Head[]>>(() => {
  const t = Math.floor(playback.t);
  const out: Record<string, Head[]> = {};
  for (const chart of charts.value) {
    out[chart.metric.key] = chart.lines.map((line) => {
      const venue = venues.value.find((v) => v.slug === line.key);
      const row = venue ? data.rowAt(venue.index, t) : null;
      const raw = row ? row[chart.metric.key] : null;
      const value = typeof raw === "number" ? raw : null;
      return {
        key: line.key,
        color: line.color,
        cx: x.value(t),
        cy: value === null ? CHART_H - PAD.bottom : chart.y(value),
        value,
      };
    });
  }
  return out;
});

function fmt(value: number | null, metric: WalkMetric): string {
  if (value === null || value === undefined) return "✕";
  if (metric.format === "usd") {
    if (value >= 1_000_000) return `$${(value / 1_000_000).toFixed(1)}M`;
    if (value >= 1_000) return `$${(value / 1_000).toFixed(0)}k`;
    if (value >= 1) return `$${value.toFixed(0)}`;
    return `$${value.toFixed(2)}`;
  }
  return `${value.toFixed(2)}c`;
}

function headline(chart: WalkChart): number | null {
  const head = heads.value[chart.metric.key] ?? [];
  const aggregate = head.find((h) => h.key === "all");
  const shown = aggregate ?? head[0];
  return shown ? shown.value : null;
}
</script>

<template>
  <section ref="host" class="walk-grid" aria-label="Metric walk charts">
    <figure v-for="chart in charts" :key="chart.metric.key" class="walk-card">
      <figcaption>
        <span class="label">{{ chart.metric.label }}</span>
        <span class="value" :class="{ unfillable: headline(chart) === null }">
          {{ fmt(headline(chart), chart.metric) }}
        </span>
      </figcaption>
      <svg :width="cardWidth" :height="CHART_H" role="img" :aria-label="chart.metric.label">
        <defs>
          <clipPath :id="`clip-${chart.metric.key}`">
            <rect x="0" y="0" :width="clipWidth" :height="CHART_H" />
          </clipPath>
        </defs>
        <line
          v-if="chart.zero !== null"
          class="zero"
          :x1="PAD.left"
          :x2="cardWidth - PAD.right"
          :y1="chart.zero"
          :y2="chart.zero"
        />
        <g v-for="line in chart.lines" :key="line.key">
          <path
            class="line faded"
            :d="line.path"
            :stroke="line.color"
            :stroke-dasharray="line.dashed ? '3 3' : undefined"
          />
          <path
            class="line bright"
            :d="line.path"
            :stroke="line.color"
            :stroke-dasharray="line.dashed ? '3 3' : undefined"
            :clip-path="`url(#clip-${chart.metric.key})`"
          />
        </g>
        <g v-for="head in heads[chart.metric.key] ?? []" :key="`head-${head.key}`">
          <circle
            v-if="head.value !== null"
            :cx="head.cx"
            :cy="head.cy"
            r="2.2"
            :fill="head.color"
          />
        </g>
      </svg>
    </figure>
  </section>
</template>

<style scoped>
.walk-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}

.walk-card {
  margin: 0;
  padding: 0.45rem 0.55rem 0.2rem;
  background: var(--panel);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  overflow: hidden;
}

figcaption {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.5rem;
  margin-bottom: 0.15rem;
}

.label {
  font-size: 0.7rem;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  opacity: 0.6;
}

.value {
  font-family: var(--font-mono);
  font-size: 0.78rem;
  font-variant-numeric: tabular-nums;
}

.value.unfillable {
  color: var(--danger);
}

svg {
  display: block;
}

.zero {
  stroke: var(--border-strong);
  stroke-width: 1;
}

.line {
  fill: none;
  stroke-width: 1;
  stroke-linejoin: round;
}

.line.faded {
  opacity: var(--walk-fade);
}

.line.bright {
  opacity: var(--walk-bright);
}
</style>
