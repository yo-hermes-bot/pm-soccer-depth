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

/** Okabe–Ito, colorblind-safe; aggregate is dashed white. */
export const VENUE_COLORS: Record<string, string> = {
  polymarket: "#0072B2",
  hyperliquid: "#009E73",
  pascal: "#E69F00",
  magicmarkets: "#D55E00",
  predictfun: "#56B4E9",
  sxbet: "#CC79A7",
  limitless: "#F0E442",
  pred: "#999999",
  all: "#FFFFFF",
};

export const DEFAULT_DEPTH_DOMAIN_C = 15;

export interface DepthDomain {
  key: string;
  label: string;
  /** Half width around the mid, or an absolute range. */
  half?: number;
  fixed?: [number, number];
}

export const DEPTH_DOMAINS: DepthDomain[] = [
  { key: "5c", label: "±5c", half: 5 },
  { key: "10c", label: "±10c", half: 10 },
  { key: "15c", label: "±15c", half: 15 },
  { key: "20c", label: "±20c", half: 20 },
  { key: "full", label: "full [0:100]", fixed: [0, 100] },
  { key: "bounded", label: "bounded [5:95]", fixed: [5, 95] },
];

export const DEFAULT_DEPTH_DOMAIN = "15c";

/** Drill-down half window around a match event, in minutes. */
export const DRILL_HALF_WINDOW_MIN = 10;

export interface WalkMetric {
  key: keyof import("./types").ProcessedRow;
  label: string;
  group: "buy" | "sell" | "spread" | "liquidity" | "price";
  format: "cents" | "usd";
}

export const WALK_METRICS: WalkMetric[] = [
  { key: "buy_slip_10_c", label: "Buy $10", group: "buy", format: "cents" },
  { key: "buy_slip_100_c", label: "Buy $100", group: "buy", format: "cents" },
  { key: "buy_slip_1000_c", label: "Buy $1k", group: "buy", format: "cents" },
  { key: "sell_slip_10_c", label: "Sell $10", group: "sell", format: "cents" },
  { key: "sell_slip_100_c", label: "Sell $100", group: "sell", format: "cents" },
  { key: "sell_slip_1000_c", label: "Sell $1k", group: "sell", format: "cents" },
  { key: "spread_10_c", label: "Spread $10", group: "spread", format: "cents" },
  { key: "liq_5c_usd", label: "Liquidity 5c", group: "liquidity", format: "usd" },
  { key: "mid_c", label: "Price", group: "price", format: "cents" },
];
