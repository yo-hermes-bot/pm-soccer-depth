<script setup lang="ts">
import { computed } from "vue";

import { VENUE_COLORS } from "../../shared/constants";
import type { ProcessedRow, VenueMeta } from "../../shared/types";
import { useDataStore } from "../../stores/data";
import { useFiltersStore } from "../../stores/filters";
import { usePlaybackStore } from "../../stores/playback";

const data = useDataStore();
const filters = useFiltersStore();
const playback = usePlaybackStore();

const t = computed(() => Math.floor(playback.t));

interface TableRow {
  venue: VenueMeta;
  row: ProcessedRow | null;
  age: number | null;
}

const rows = computed<TableRow[]>(() =>
  filters.visibleVenues.map((venue) => {
    const row = data.rowAt(venue.index, t.value);
    const last = data.lastUpdate[venue.index]?.[t.value] ?? -1;
    return {
      venue,
      row,
      age: last < 0 ? null : t.value - last,
    };
  }),
);

const SLIP_COLUMNS = [
  { key: "buy_slip_10_c", label: "Buy $10" },
  { key: "buy_slip_100_c", label: "Buy $100" },
  { key: "buy_slip_1000_c", label: "Buy $1k" },
  { key: "sell_slip_10_c", label: "Sell $10" },
  { key: "sell_slip_100_c", label: "Sell $100" },
  { key: "sell_slip_1000_c", label: "Sell $1k" },
] as const;

function cents(value: number | null | undefined): string {
  return value === null || value === undefined ? "–" : `${value.toFixed(2)}c`;
}

function usd(value: number | null | undefined): string {
  if (value === null || value === undefined) return "–";
  if (value >= 1_000_000) return `$${(value / 1_000_000).toFixed(2)}M`;
  if (value >= 1_000) return `$${(value / 1_000).toFixed(1)}k`;
  return `$${value.toFixed(0)}`;
}

function slip(row: ProcessedRow | null, key: string): string {
  if (!row) return "–";
  const value = row[key as keyof ProcessedRow];
  if (value === null || value === undefined) return "not fillable";
  return cents(value as number);
}

function age(value: number | null): string {
  if (value === null) return "–";
  if (value < 60) return `${value}s`;
  const minutes = Math.floor(value / 60);
  const seconds = value % 60;
  return `${minutes}m ${String(seconds).padStart(2, "0")}s`;
}
</script>

<template>
  <section class="metrics-table" aria-label="Metrics at the current second">
    <header>
      <h2>Metrics</h2>
      <span class="at">t = {{ t }}s</span>
    </header>
    <div class="scroll">
      <table>
        <thead>
          <tr>
            <th scope="col" class="venue">Venue</th>
            <th scope="col">Mid</th>
            <th scope="col">Spread $10</th>
            <th scope="col">Liq 5c</th>
            <th v-for="column in SLIP_COLUMNS" :key="column.key" scope="col">
              {{ column.label }}
            </th>
            <th scope="col">Age</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="entry in rows" :key="entry.venue.slug">
            <th scope="row" class="venue">
              <span
                class="dot"
                :style="{ background: VENUE_COLORS[entry.venue.slug] ?? '#888' }"
              />
              {{ entry.venue.label }}
              <span v-if="entry.venue.low_data" class="badge">low data</span>
            </th>
            <td>{{ cents(entry.row?.mid_c) }}</td>
            <td>{{ cents(entry.row?.spread_10_c) }}</td>
            <td>{{ usd(entry.row?.liq_5c_usd) }}</td>
            <td
              v-for="column in SLIP_COLUMNS"
              :key="column.key"
              :class="{
                missing:
                  entry.row &&
                  (entry.row[column.key] === null ||
                    entry.row[column.key] === undefined),
              }"
            >
              {{ slip(entry.row, column.key) }}
            </td>
            <td class="age">{{ age(entry.age) }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
</template>

<style scoped>
.metrics-table {
  background: var(--panel);
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  overflow: hidden;
}

header {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  padding: 0.6rem 0.9rem;
  border-bottom: 1px solid var(--hover);
}

h2 {
  margin: 0;
  font-size: 0.8rem;
  font-weight: 600;
}

.at {
  font-size: 0.72rem;
  opacity: 0.5;
  font-variant-numeric: tabular-nums;
}

.scroll {
  overflow-x: auto;
}

table {
  font-family: var(--font-mono);
  width: 100%;
  border-collapse: collapse;
  font-size: 0.76rem;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

th,
td {
  padding: 0.38rem 0.7rem;
  text-align: right;
  border-bottom: 1px solid var(--hover);
}

thead th {
  font-weight: 500;
  font-size: 0.68rem;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  opacity: 0.55;
  position: sticky;
  top: 0;
  background: var(--panel);
}

.venue {
  text-align: left;
  font-weight: 500;
}

.dot {
  display: inline-block;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  margin-right: 0.35rem;
}

.badge {
  margin-left: 0.35rem;
  padding: 0.05rem 0.3rem;
  border-radius: var(--radius-xs);
  background: var(--danger-soft);
  color: #ef9a9a;
  font-size: 0.6rem;
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

td.missing {
  color: var(--danger);
  opacity: 0.8;
}

tbody tr:hover {
  background: var(--hover);
}

.age {
  opacity: 0.6;
}
</style>
