# ADR 0002 – Comparison replay page (spec 002)

- Status: accepted
- Date: 2026-12-23
- Branch: `spec/002-comparison-page`
- Related spec: `spec/002-comparison-page.md`
- Reference: `claude.html`

## Context

`claude.html` is a standalone replay page for Liverpool 2–1 Tottenham comparing two venues:
ladders and depth curves, depth heatmap, mid/spread/liquidity/slippage charts, event zoom
and MP4 export. It embeds an ~88 MB decoded binary blob of the same data already produced by
`apps/prep` into `data/processed/liverpool-vs-tottenham`. The existing Vue app (spec 001)
lives on `spec/001-soccer-depth-visualizer-v2` and is not yet on `main`.

## Decisions

### 1. Data and branch base

- Build on the existing processed parquet/meta loader instead of embedding the reference
  binary. Parquet has full depth and all metrics; comparison-specific transforms are
  computed in the browser: touch spread, slippage-from-mid, 1c heatmap notional bins.
- No prep/data-model changes; `docs/er-diagram.md` unaffected.
- Because `main` lacks `apps/web`, branch `spec/002-comparison-page` is stacked on
  `spec/001-soccer-depth-visualizer-v2`; the PR targets `main` and is stacked on PR #22
  until 001 merges.

### 2. Routing and feature slices

- Simple pathname routing (`/compare` -> `ComparisonPage`, `/` -> existing app) without a
  router dependency; cross-links between views.
- Comparison state in `stores/compare.ts`: selected game/outcome, cached all-outcome frames
  (for outcome-button mids), venue A/B, playback time/window, event selection/reference,
  zoom/minor/display toggles, export state.
- Feature slices: `compare-topbar`, `compare-events`, `compare-timeline`, `compare-books`,
  `compare-heatmap`, `compare-charts`, `compare-export`; shared helpers in
  `shared/compare.ts`; tokens in `shared/constants.ts`.

### 3. Behavior parity choices

- Default game `liverpool-vs-tottenham`, venues polymarket/hyperliquid, outcome home, paused
  at kickoff (t=1800), speed 60×, truthy ladder, heatmap off, minor events off, zoom ±10 min.
- Spread chart uses touch spread `best_ask - best_bid` as in claude.html (not parquet
  `spread_10_c`). Slippage from mid = touch distance to mid + parquet relative walk.
- Heatmap bins computed from full parquet depth with log-scaled alpha, because the reference
  stores precomputed 1c density bins.
- Events exclude out-of-window LINEUP_CONFIRMED and `*_OFF` substitution rows; minor toggle
  adds yellows and `*_ON` subs; icons and running goal score match the reference.
- Export uses WebCodecs + `mp4-muxer` in the browser, snapshotting the DOM via SVG
  foreignObject with local fonts.

## Flows

```
index.json + meta.json + 3 outcome parquet files -> compare store
  -> topbar / events / timeline (window, t, ref, selection)
  -> books (depth + ladder + %bar), heatmap, metric line charts
  -> export: clone page per frame -> VideoFrame -> MP4 -> download
```

## Verification

- `cd apps/web && bun run typecheck && bun run build`.
- `agent-browser` smoke: `/` -> link -> `/compare`, outcomes, playback, window range, event
  zoom, ladders/heatmap/charts, light/dark themes, export behavior, no console errors.

## Consequences / risks

- Stacked PR includes spec 001 commits while its base is `main`.
- All three outcome files are loaded on the comparison page (~several MB); cached once.
- WebCodecs export is Chromium-oriented; other browsers show a guard message.
