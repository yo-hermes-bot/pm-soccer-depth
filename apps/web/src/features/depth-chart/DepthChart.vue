<script setup lang="ts">
import { area, curveStepAfter, line, scaleLinear, scaleLog } from "d3";
import { computed, onBeforeUnmount, onMounted, ref } from "vue";

import { buildDepthSeries, medianDepth, toDepthBook } from "../../charts/depth";
import { CHART, DEPTH_DOMAINS, VENUE_COLORS } from "../../shared/constants";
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
const width = ref(800);
const height = CHART.depthHeight;

let observer: ResizeObserver | null = null;
onMounted(() => {
  if (!host.value) return;
  observer = new ResizeObserver((entries) => {
    width.value = Math.max(entries[0].contentRect.width, 240);
  });
  observer.observe(host.value);
});
onBeforeUnmount(() => observer?.disconnect());

const margin = CHART.depthMargin;
const innerWidth = computed(() => width.value - margin.left - margin.right);
const innerHeight = height - margin.top - margin.bottom;

const venues = computed(() =>
  filters.visibleVenues.filter((venue) => venue.slug !== "all"),
);

const aggregateIndex = computed(
  () => game.meta?.venues.find((venue) => venue.slug === "all")?.index ?? null,
);

const mid = computed(() => {
  if (aggregateIndex.value === null) return 50;
  return data.rowAt(aggregateIndex.value, playback.t)?.mid_c ?? 50;
});

const domainConfig = computed(
  () =>
    DEPTH_DOMAINS.find((item) => item.key === filters.depthDomain) ??
    DEPTH_DOMAINS[2],
);

const domain = computed<[number, number]>(() => {
  const config = domainConfig.value;
  if (config.fixed) return config.fixed;
  const m = mid.value;
  const half = config.half ?? 15;
  return [Math.max(0, m - half), Math.min(100, m + half)];
});

const books = computed(() => {
  const out = [];
  for (const venue of venues.value) {
    const row = data.rowAt(venue.index, playback.t);
    if (row) out.push(toDepthBook(venue.slug, row));
  }
  return out;
});

const series = computed(() =>
  buildDepthSeries(books.value, mid.value, domain.value),
);

const medians = computed(() => {
  if (!drill.event) return [];
  const from = Math.max(0, drill.event.t_sec - 600);
  const to = drill.event.t_sec;
  return venues.value.map((venue) => ({
    key: venue.slug,
    color: VENUE_COLORS[venue.slug] ?? "#888",
    median: medianDepth(data.byVenue[venue.index] ?? [], from, to),
  }));
});

const x = computed(() =>
  scaleLinear().domain(domain.value).range([0, innerWidth.value]),
);

const yDomain = computed<[number, number]>(() => {
  const values: number[] = [
    ...series.value.aggregate.map((point) => point.y),
    ...medians.value.flatMap((entry) =>
      [...entry.median.bid, ...entry.median.ask].filter(
        (value): value is number => value !== null,
      ),
    ),
  ];
  for (const band of series.value.bands) {
    for (const point of band.points) values.push(point.upper - point.lower);
  }
  if (filters.depthLog) {
    const positive = values.filter((value) => value > 0);
    const max = Math.max(...positive, 1);
    const min = positive.length ? Math.min(...positive) : 1;
    return [Math.max(min / 2, 1e-3), max * 1.1];
  }
  return [0, Math.max(...values, 1) * 1.05];
});

const y = computed(() => {
  const scale = filters.depthLog ? scaleLog() : scaleLinear();
  return scale
    .domain(yDomain.value)
    .range([innerHeight, 0])
    .clamp(true);
});

const areaGen = area<{ x: number; lower: number; upper: number }>()
  .x((d) => x.value(d.x))
  .y0((d) => y.value(d.lower))
  .y1((d) => y.value(d.upper))
  .curve(curveStepAfter);

const lineGen = line<{ x: number; y: number }>()
  .x((d) => x.value(d.x))
  .y((d) => y.value(d.y))
  .curve(curveStepAfter);

const bands = computed(() =>
  series.value.bands.map((band) => ({
    key: band.key,
    color: VENUE_COLORS[band.key] ?? "#888",
    area: !filters.depthLog,
    d: filters.depthLog
      ? (lineGen(
          band.points.map((point) => ({
            x: point.x,
            y: point.upper - point.lower,
          })),
        ) ?? "")
      : (areaGen(band.points) ?? ""),
  })),
);

const aggregatePath = computed(() => lineGen(series.value.aggregate) ?? "");

const medianPaths = computed(() => {
  if (medians.value.length === 0) return [];
  return medians.value.map((entry) => {
    const points: { x: number; y: number }[] = [];
    const lo = Math.ceil(domain.value[0]);
    const hi = Math.floor(domain.value[1]);
    for (let bin = lo; bin <= hi; bin += 1) {
      const value =
        bin <= mid.value ? entry.median.bid[bin] : entry.median.ask[bin];
      if (value === null) continue;
      points.push({ x: bin, y: value });
    }
    return { key: entry.key, color: entry.color, d: lineGen(points) ?? "" };
  });
});

const xTicks = computed(() =>
  x.value.ticks(6).map((value) => ({ value, x: x.value(value) })),
);

const yTicks = computed(() =>
  y.value.ticks(4).map((value) => ({ value, y: y.value(value) })),
);

function fmtUsd(value: number): string {
  if (value >= 1_000_000) return `$${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1_000) return `$${(value / 1_000).toFixed(0)}k`;
  if (value >= 1) return `$${value.toFixed(0)}`;
  return `$${value.toFixed(2)}`;
}
</script>

<template>
  <figure class="depth">
    <figcaption>
      <span>Liquidity depth</span>
      <div class="controls">
        <button
          type="button"
          class="log-toggle"
          :aria-pressed="filters.depthLog"
          :class="{ active: filters.depthLog }"
          title="Log scale: unstacked venue lines"
          @click="filters.toggleLog()"
        >
          log
        </button>
        <select
          :value="filters.depthDomain"
          aria-label="Depth x domain"
          @change="
            filters.setDepthDomain(
              ($event.target as HTMLSelectElement).value,
              data.outcome,
            )
          "
        >
          <option
            v-for="option in DEPTH_DOMAINS"
            :key="option.key"
            :value="option.key"
          >
            {{ option.label }}
          </option>
        </select>
      </div>
    </figcaption>
    <div ref="host" class="plot">
      <svg :width="width" :height="height" role="img" aria-label="Order book depth by venue">
        <g :transform="`translate(${margin.left},${margin.top})`">
          <g class="grid">
            <line
              v-for="tick in yTicks"
              :key="`gy-${tick.value}`"
              :x1="0"
              :x2="innerWidth"
              :y1="tick.y"
              :y2="tick.y"
            />
          </g>
          <path
            v-for="band in bands"
            :key="band.key"
            :d="band.d"
            :fill="band.area ? band.color : 'none'"
            fill-opacity="0.5"
            :stroke="band.area ? 'none' : band.color"
            stroke-width="1"
          />
          <path :d="aggregatePath" class="aggregate" />
          <path
            v-for="entry in medianPaths"
            :key="`median-${entry.key}`"
            :d="entry.d"
            class="median"
            :stroke="entry.color"
          />
          <line
            class="mid"
            :x1="x(mid)"
            :x2="x(mid)"
            :y1="0"
            :y2="innerHeight"
          />
          <g class="axis-x">
            <g v-for="tick in xTicks" :key="`x-${tick.value}`" :transform="`translate(${tick.x},0)`">
              <line :y1="innerHeight" :y2="innerHeight + 4" />
              <text :y="innerHeight + 16" text-anchor="middle">{{ tick.value }}c</text>
            </g>
          </g>
          <g class="axis-y">
            <text
              v-for="tick in yTicks"
              :key="`y-${tick.value}`"
              :x="-8"
              :y="tick.y"
              text-anchor="end"
              dominant-baseline="middle"
            >
              {{ fmtUsd(tick.value) }}
            </text>
          </g>
        </g>
      </svg>
      <p v-if="books.length === 0" class="empty">No book at this second.</p>
    </div>
  </figure>
</template>

<style scoped>
.depth {
  margin: 0;
  flex: none;
  display: flex;
  flex-direction: column;
  min-height: 0;
  background: var(--panel);
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  overflow: hidden;
}

figcaption {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 1rem;
  padding: 0.6rem 0.9rem;
  font-size: 0.8rem;
  font-weight: 600;
  border-bottom: 1px solid var(--hover);
}

.hint {
  font-weight: 400;
  opacity: 0.5;
  font-size: 0.72rem;
}

.controls {
  display: flex;
  align-items: center;
  gap: 0.4rem;
}

.controls select {
  padding: 0.15rem 0.35rem;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-sm);
  background: var(--input);
  color: inherit;
  font: inherit;
  font-size: 0.7rem;
}

.log-toggle {
  padding: 0.15rem 0.5rem;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-sm);
  background: transparent;
  color: inherit;
  font: inherit;
  font-size: 0.68rem;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  cursor: pointer;
}

.log-toggle.active {
  background: var(--fg);
  color: var(--bg);
}

.plot {
  position: relative;
  flex: 1;
  min-height: 0;
}

svg {
  display: block;
}

.grid line {
  stroke: var(--grid);
  stroke-width: 1;
}

.aggregate {
  fill: none;
  stroke: var(--aggregate);
  stroke-width: 1.4;
  stroke-dasharray: 4 3;
}

.median {
  fill: none;
  stroke-width: 1.1;
  stroke-dasharray: 2 3;
  opacity: 0.75;
}

.mid {
  stroke: var(--faint);
  stroke-width: 1;
  stroke-dasharray: 2 3;
}

.axis-x line {
  stroke: var(--faint);
}

.axis-x text,
.axis-y text {
  font-family: var(--font-mono);
  fill: var(--fg);
  opacity: 0.55;
  font-size: 10px;
}

.empty {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  margin: 0;
  font-size: 0.8rem;
  opacity: 0.5;
}
</style>
