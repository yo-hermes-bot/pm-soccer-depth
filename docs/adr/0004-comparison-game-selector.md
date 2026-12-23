# ADR 0004 – Comparison game selector and deep links

- Status: accepted
- Date: 2026-12-23
- Branch: `spec/004-comparison-game-selector` (stacked on `spec/003-uniform-theme`)
- Related spec: `spec/004-comparison-game-selector.md`

## Context

The comparison replay page (`/compare`) loads a single default processed game
(`liverpool-vs-tottenham`) from `data/processed/index.json`. The processed dataset
already contains `man-city-vs-hull` (match 2645352), and the compare store already has a
`selectGame(slug)` loading path, but there is no game list, selector UI, or deep link to
open the second game. The human asked to add Manchester City vs Hull City to
`ComparisonPage.vue`.

## Decisions

### 1. Game list comes from the processed index

- `compare` store keeps `games: GameSummary[]` loaded from `loadProcessedIndex()` so the
  rail selector always reflects the processed games (no hardcoded match list in the UI).
- Default remains `liverpool-vs-tottenham` for backward compatibility with spec 002;
  fallback is the first processed game if the default is absent.

### 2. Selection via rail buttons and `?game=` query

- A new `CompareGameSelect.vue` rail section lists games as buttons (team names + match
  id), matching the main page `GameSelect` styling and shared theme tokens.
- `/compare?game=<slug>` resolves a valid processed game on load. Selecting a game
  updates the query string with `history.replaceState` (no reload, no router dependency),
  preserving other query params. Invalid or missing `game` falls back to the default.
- `selectGame` resets per-game state (meta, cached frames, outcome, playback, window,
  events/reference, error) before loading meta and all three outcomes, matching the
  existing race-safe request counters. Reselecting the currently loaded game is a no-op.

### 3. Per-game export filename

- Export download name is derived from the selected game slug instead of the hardcoded
  `liverpool-spurs-replay`, with the existing base as fallback when no slug is set.

### 4. Branching and review

- `main` still lacks `apps/web`; branch is stacked on `spec/003-uniform-theme` (itself
  stacked on `spec/002-comparison-page`). PR targets `main` and must not be merged by the
  agent.

## Flows

```
/compare or /compare?game=<slug>
  -> stores/compare.load()
     -> GET /data/index.json -> games
     -> resolve slug: valid ?game= > default liverpool > first game
     -> selectGame(slug)
        -> replaceState ?game=slug
        -> GET /data/<slug>/meta.json; reset window/current sec
        -> load home/draw/away parquet frames
  -> CompareGameSelect buttons -> selectGame(slug)

Man City vs Hull selected:
  title "Manchester City 2–1 Hull City"
  outcomes Manchester City / Draw / Hull City
  events + phases + score stretches + books/charts from man-city-vs-hull meta/parquet
```

## Verification

- `cd apps/web && bun run typecheck && bun run build`.
- `agent-browser`: `/compare` default Liverpool, selector switch to Man City vs Hull,
  direct `/compare?game=man-city-vs-hull`, outcome switch, venue A/B, event zoom,
  heatmap toggle, charts, no console errors.
- Confirm `docs/er-diagram.md` remains absent/unchanged.

## Consequences / open risks

- All three outcome frames for both games are cached in browser memory once loaded;
  switching games reuses cached parquet frames where available while still resetting UI
  state.
- Query-param deep link is simple and reload-safe; no browser back/forward history entries
  are created for game switches.
