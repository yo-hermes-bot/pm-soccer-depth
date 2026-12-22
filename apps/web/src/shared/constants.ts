/**
 * Every color, default, speed, domain, size and threshold lives here so the
 * whole app can be re-skinned by editing this one file.
 */
export const THEME = {
  background: "#0B0E14",
  panel: "#131722",
  panelRaised: "#171C29",
  text: "#E6E6E6",
  textMuted: "rgba(230, 230, 230, 0.55)",
  textFaint: "rgba(230, 230, 230, 0.35)",
  grid: "#2A2F3A",
  border: "rgba(230, 230, 230, 0.08)",
  borderStrong: "rgba(230, 230, 230, 0.16)",
  hover: "rgba(230, 230, 230, 0.06)",
  selection: "rgba(230, 230, 230, 0.12)",
  input: "#0F131C",
  bid: "#26A69A",
  ask: "#EF5350",
  danger: "#EF5350",
  dangerSoft: "rgba(239, 83, 80, 0.18)",
  dangerText: "#EF9A9A",
  warn: "#F0C808",
  warnSoft: "rgba(240, 200, 8, 0.18)",
  played: "rgba(38, 166, 154, 0.07)",
  playedEdge: "rgba(38, 166, 154, 0.55)",
  playedText: "#7FD4C8",
  aggregate: "#FFFFFF",
} as const;

export type Theme = typeof THEME;

export const FONTS = {
  sans: '"Inter", "Avenir Next", "Segoe UI", system-ui, sans-serif',
  mono: '"JetBrains Mono", "SF Mono", ui-monospace, "Cascadia Mono", monospace',
} as const;

export const RADII = {
  xs: "4px",
  sm: "5px",
  md: "8px",
  lg: "10px",
  pill: "999px",
} as const;

export const LAYOUT = {
  leftPaneMin: "280px",
  leftRatio: 1,
  rightRatio: 3,
  paneGap: "1px",
  panePadding: "1.5rem",
} as const;

export const CHART = {
  depthHeight: 340,
  depthMargin: { top: 14, right: 14, bottom: 26, left: 46 },
  walkHeight: 84,
  walkGap: 10,
  walkPad: { top: 6, right: 4, bottom: 4, left: 4 },
  walkSamples: 500,
  walkFade: 0.18,
  walkBright: 0.9,
} as const;

/**
 * The same tokens as CSS custom properties, bound once on the app root.
 * Components only ever reference `var(--token)`.
 */
export const CSS_VARS: Record<string, string> = {
  "--bg": THEME.background,
  "--panel": THEME.panel,
  "--panel-raised": THEME.panelRaised,
  "--fg": THEME.text,
  "--muted": THEME.textMuted,
  "--faint": THEME.textFaint,
  "--grid": THEME.grid,
  "--border": THEME.border,
  "--border-strong": THEME.borderStrong,
  "--hover": THEME.hover,
  "--selection": THEME.selection,
  "--input": THEME.input,
  "--bid": THEME.bid,
  "--ask": THEME.ask,
  "--danger": THEME.danger,
  "--danger-soft": THEME.dangerSoft,
  "--danger-text": THEME.dangerText,
  "--warn": THEME.warn,
  "--warn-soft": THEME.warnSoft,
  "--played": THEME.played,
  "--played-edge": THEME.playedEdge,
  "--played-text": THEME.playedText,
  "--aggregate": THEME.aggregate,
  "--font-sans": FONTS.sans,
  "--font-mono": FONTS.mono,
  "--radius-sm": RADII.sm,
  "--radius-xs": RADII.xs,
  "--radius-md": RADII.md,
  "--radius-lg": RADII.lg,
  "--radius-pill": RADII.pill,
  "--walk-fade": String(CHART.walkFade),
  "--walk-bright": String(CHART.walkBright),
  "--left-pane-min": LAYOUT.leftPaneMin,
  "--pane-gap": LAYOUT.paneGap,
  "--pane-padding": LAYOUT.panePadding,
};

/** Base URL of the committed prep output (served by the vite plugin). */
export const DATA_BASE = "/data/processed";

export const DEFAULT_OUTCOME = "home" as const;

/** Match seconds per real second. */
export const SPEEDS = [10, 50, 100, 300, 1000] as const;
export const DEFAULT_SPEED = 100;

export const MARKER_COLORS = {
  goal: THEME.aggregate,
  yellow: THEME.warn,
  red: THEME.danger,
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
  all: THEME.aggregate,
};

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
