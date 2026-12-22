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
