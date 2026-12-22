import type { ProcessedRow } from "../shared/types";

export interface WalkPoint {
  t: number;
  value: number;
}

/** Split a metric column into contiguous non-null segments, downsampled. */
export function sampleSegments(
  column: (ProcessedRow | null)[],
  metric: keyof ProcessedRow,
  step: number,
  from = 0,
  to?: number,
): WalkPoint[][] {
  const segments: WalkPoint[][] = [];
  let current: WalkPoint[] = [];
  const end = Math.min(to ?? column.length, column.length);
  for (let t = Math.max(0, from); t < end; t += step) {
    const row = column[t];
    const value = row ? row[metric] : null;
    if (value === null || value === undefined || typeof value !== "number") {
      if (current.length > 0) {
        segments.push(current);
        current = [];
      }
      continue;
    }
    current.push({ t, value });
  }
  if (current.length > 0) segments.push(current);
  return segments;
}

export function extentOf(segments: WalkPoint[][]): [number, number] | null {  let min = Infinity;
  let max = -Infinity;
  for (const segment of segments) {
    for (const point of segment) {
      if (point.value < min) min = point.value;
      if (point.value > max) max = point.value;
    }
  }
  return min <= max ? [min, max] : null;
}

export function pathOf(
  segments: WalkPoint[][],
  x: (t: number) => number,
  y: (value: number) => number,
): string {
  return segments
    .map((segment) =>
      segment
        .map(
          (point, i) =>
            `${i === 0 ? "M" : "L"}${x(point.t).toFixed(2)},${y(point.value).toFixed(2)}`,
        )
        .join(""),
    )
    .join("");
}
