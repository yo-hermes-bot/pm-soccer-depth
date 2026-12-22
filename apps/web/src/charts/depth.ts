import type { BookLevel, ProcessedRow } from "../shared/types";

export interface DepthBand {
  key: string;
  points: { x: number; lower: number; upper: number }[];
}

export interface DepthSeries {
  xs: number[];
  bands: DepthBand[];
  aggregate: { x: number; y: number }[];
  maxY: number;
}

export interface DepthBook {
  venue: string;
  bids: BookLevel[];
  asks: BookLevel[];
}

const MICROS = 1e6;

/** Convert a processed row into a book with cent prices and USD notional. */
export function toDepthBook(venue: string, row: ProcessedRow): DepthBook {
  const bids: BookLevel[] = [];
  const bidPx = row.bid_px_micros ?? [];
  const bidSz = row.bid_sz_micros ?? [];
  for (let i = 0; i < bidPx.length; i += 1) {
    bids.push({
      price: bidPx[i] / 10_000,
      size: (bidPx[i] * bidSz[i]) / (MICROS * MICROS),
    });
  }
  const asks: BookLevel[] = [];
  const askPx = row.ask_px_micros ?? [];
  const askSz = row.ask_sz_micros ?? [];
  for (let i = 0; i < askPx.length; i += 1) {
    asks.push({
      price: askPx[i] / 10_000,
      size: (askPx[i] * askSz[i]) / (MICROS * MICROS),
    });
  }
  return { venue, bids, asks };
}

/**
 * Cumulative depth curves on a shared price grid.
 *
 * Bids accumulate from the best bid downwards (liquidity available at or
 * above a price), asks from the best ask upwards.  Around the mid, the bid
 * curve is drawn left of it and the ask curve right of it; bands are stacked
 * in venue order.
 */
export function buildDepthSeries(
  books: DepthBook[],
  mid: number,
  domain: [number, number],
): DepthSeries {
  const [lo, hi] = domain;
  const xs = new Set<number>([lo, hi, Math.min(Math.max(mid, lo), hi)]);
  for (const book of books) {
    for (const level of [...book.bids, ...book.asks]) {
      if (level.price >= lo && level.price <= hi) xs.add(level.price);
    }
  }
  const grid = [...xs].sort((a, b) => a - b);

  const values: Record<string, number[]> = {};
  for (const book of books) {
    const bids = [...book.bids].sort((a, b) => b.price - a.price);
    const asks = [...book.asks].sort((a, b) => a.price - b.price);
    const out: number[] = [];
    let askPointer = 0;
    let askSum = 0;
    // Bids sorted best-first: for an increasing price x the levels with
    // price >= x are a shrinking prefix, so drop from the end of it.
    let bidCount = bids.length;
    let bidSum = bids.reduce((sum, level) => sum + level.size, 0);
    for (const x of grid) {
      while (bidCount > 0 && bids[bidCount - 1].price < x) {
        bidCount -= 1;
        bidSum -= bids[bidCount].size;
      }
      while (askPointer < asks.length && asks[askPointer].price <= x) {
        askSum += asks[askPointer].size;
        askPointer += 1;
      }
      out.push(x <= mid ? bidSum : askSum);
    }
    values[book.venue] = out;
  }

  const keys = books.map((book) => book.venue);
  const running = new Array(grid.length).fill(0) as number[];
  const bands: DepthBand[] = [];
  for (const key of keys) {
    const points = grid.map((x, i) => {
      const lower = running[i];
      const upper = lower + (values[key]?.[i] ?? 0);
      running[i] = upper;
      return { x, lower, upper };
    });
    bands.push({ key, points });
  }

  return {
    xs: grid,
    bands,
    aggregate: grid.map((x, i) => ({ x, y: running[i] })),
    maxY: Math.max(...running, 0),
  };
}

export interface MedianDepth {
  bid: (number | null)[];
  ask: (number | null)[];
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  values.sort((a, b) => a - b);
  const middle = values.length >> 1;
  return values.length % 2
    ? values[middle]
    : (values[middle - 1] + values[middle]) / 2;
}

/**
 * Per-cent-bin median cumulative notional over the seconds [from, to), used
 * as the drill-down baseline on the depth chart.
 */
export function medianDepth(
  column: (ProcessedRow | null)[],
  from: number,
  to: number,
): MedianDepth {
  const bidSamples: number[][] = Array.from({ length: 101 }, () => []);
  const askSamples: number[][] = Array.from({ length: 101 }, () => []);
  for (let t = Math.max(0, from); t < Math.min(to, column.length); t += 1) {
    const row = column[t];
    if (!row) continue;
    const bids = (row.bid_px_micros ?? [])
      .map((price, i) => ({
        price: price / 10_000,
        size: (price * (row.bid_sz_micros ?? [])[i]) / (MICROS * MICROS),
      }))
      .sort((a, b) => b.price - a.price);
    const asks = (row.ask_px_micros ?? [])
      .map((price, i) => ({
        price: price / 10_000,
        size: (price * (row.ask_sz_micros ?? [])[i]) / (MICROS * MICROS),
      }))
      .sort((a, b) => a.price - b.price);

    let pointer = 0;
    let sum = 0;
    for (let bin = 100; bin >= 0; bin -= 1) {
      while (pointer < bids.length && bids[pointer].price >= bin) {
        sum += bids[pointer].size;
        pointer += 1;
      }
      bidSamples[bin].push(sum);
    }
    pointer = 0;
    sum = 0;
    for (let bin = 0; bin <= 100; bin += 1) {
      while (pointer < asks.length && asks[pointer].price <= bin) {
        sum += asks[pointer].size;
        pointer += 1;
      }
      askSamples[bin].push(sum);
    }
  }
  return {
    bid: bidSamples.map(median),
    ask: askSamples.map(median),
  };
}
