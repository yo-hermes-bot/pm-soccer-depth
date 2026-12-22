/**
 * Every color, default, speed, domain, size and threshold lives here so the
 * whole app can be re-skinned by editing this one file.
 */
export const THEME = {
  background: "#0B0E14",
  panel: "#131722",
  text: "#E6E6E6",
  grid: "#2A2F3A",
  bid: "#26A69A",
  ask: "#EF5350",
} as const;

export type Theme = typeof THEME;

/** Base URL of the committed prep output (served by the vite plugin). */
export const DATA_BASE = "/data/processed";

export const DEFAULT_OUTCOME = "home" as const;

/** Match seconds per real second. */
export const SPEEDS = [10, 50, 100, 300, 1000] as const;
export const DEFAULT_SPEED = 100;

export const MARKER_COLORS = {
  goal: "#FFFFFF",
  yellow: "#F0C808",
  red: "#EF5350",
} as const;

export const PHASE_COLORS = {
  firstHalf: "rgba(38, 166, 154, 0.22)",
  halfTime: "rgba(42, 47, 58, 0.85)",
  secondHalf: "rgba(38, 166, 154, 0.22)",
} as const;
