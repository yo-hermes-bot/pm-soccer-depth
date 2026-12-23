# 004 – Comparison game selector (Man City vs Hull)

- Status: complete – 2026-12-23 (branch `spec/004-comparison-game-selector`, stacked on `spec/003-uniform-theme`)
- Owner: human
- Executor: orchestrator with per-task subagents (`deepseek/deepseek-v4.1-flash-1214`)
- Zero code in this spec – pseudo code only.
- GitHub: epic #43, tasks #41–#42
- ADR: `docs/adr/0004-comparison-game-selector.md`

## Overall task

Make the processed `man-city-vs-hull` match replayable on `/compare` alongside the
existing `liverpool-vs-tottenham` replay:

- Comparison page loads the processed game list from `data/processed/index.json` and
  shows a rail game selector (both processed games: Manchester City vs Hull City and
  Liverpool vs Tottenham Hotspur).
- Selecting a game loads that game's meta, resets per-game comparison state (outcome,
  frames, playback, window, event selection/reference, error) and loads all three
  outcome frames for the newly selected game.
- Support deep links: `/compare?game=<slug>` selects a valid processed game on load;
  switching games updates the query parameter (without reload) so refresh/share keeps
  the selected match. Invalid/absent query falls back to the existing default
  (`liverpool-vs-tottenham`), then the first index game.
- The comparison page renders each game's own title/score, outcome labels, events,
  phase/score timeline, venues, order books and charts. Existing spec 002/003 behavior
  and theme stay intact.

## Adjacent tasks (out of scope)

- No prep pipeline, parquet, meta or processed-data changes; both games are already in
  `data/processed/` and `index.json`.
- No new matches/ingestion (Brentford vs Newcastle stays excluded).
- No route changes for `/` or `/compare`; no router dependency.
- No ER diagram change (`docs/er-diagram.md` absent/unchanged).
- No merge of any PR to `main`.

## Design

- Shared constants: comparison game-selector labels (heading `Game`, aria labels, URL
  query parameter name `game`); keep `COMPARE_DEFAULT_GAME = 'liverpool-vs-tottenham'`
  as fallback/default for backward compatibility.
- Compare store:
  - `games` list populated from `loadProcessedIndex()` in `load()`.
  - `resolveGameSlug(indexGames, querySlug)` picks a valid query game first, else the
    default if present, else the first game.
  - `selectGame(slug)` guards same-game reselect, clears meta/frames/error/ref/selection,
    pauses playback, resets outcome to `home`, loads meta + resets window/current second,
    loads/caches all 3 outcomes; updates `?game=<slug>` with `history.replaceState`
    preserving other query params.
  - Loading index/meta states stay visible in `ComparisonPage`.
- New feature slice `features/compare-game-select/CompareGameSelect.vue`: rail section
  listing `store.games` as accessible buttons (`aria-pressed`), active row styling
  matching the existing main-page `GameSelect`, teams label + match id, disabled while
  loading if needed. Placed in `ComparisonPage.vue` left rail (after brand/error, before
  Outcome).
- `ComparisonPage.vue` renders the selector and keeps all existing sections; loading
  copy covers initial index/meta/outcome load.
- Export filename: derive download base from selected game slug if straightforward, so a
  Man City export is not named after Liverpool; keep default fallback.

## Architecture

```
data/processed/index.json -> loadProcessedIndex()
  -> compare store: games list + URL ?game= resolution
  -> CompareGameSelect (rail buttons) -> compareStore.selectGame(slug)
  -> loadGameMeta(slug) + outcomeLoader.loadOutcome(slug, outcome) x3
  -> ComparisonPage sections (outcome/venues/events/toolbar/timeline/books/heatmap/charts)
```

## TODO list

Rules: every task ends in a human-verifiable state; function before theme; each task is
committed separately and its hash recorded. Subagents get fresh context per task.

- [x] **T1 – Game list, URL param and comparison game selector.**
  Load processed games in compare store; resolve `?game=<slug>` with default/first
  fallback; update query on game selection via `replaceState`; guard reselect; reset and
  reload per-game state including all outcomes; add `CompareGameSelect.vue` and wire it
  into `ComparisonPage.vue` rail with shared tokens/labels; derive export filename from
  selected game slug.
  Human verifier: `cd apps/web && bun run typecheck` passes; `/compare` shows both games
  with Liverpool active by default; clicking `Manchester City vs Hull City` shows
  `Manchester City 2–1 Hull City`, Man City/Hull City/Draw outcome labels, Man City
  events/score stretches, and URL `?game=man-city-vs-hull`; opening
  `/compare?game=man-city-vs-hull` directly loads Man City; switching back to Liverpool
  restores Liverpool; outcomes/venues still work.
  Commit: a7773fb
- [x] **T2 – Verification, docs and browser smoke for both games.**
  Run typecheck and production build; `agent-browser` smoke on `/compare` default,
  Man City selector switch, direct `?game=man-city-vs-hull` deep link, outcome switch,
  venue A/B switch, event click zoom, heatmap toggle, charts render, no console errors;
  update README and spec/ADR status; verify ER diagram absent/unchanged; fix defects.
  Human verifier: typecheck/build pass; browser checks show both games render complete
  comparison replay with no console errors; docs mention Man City vs Hull on `/compare`.
  Verified 2026-12-23: `bun run typecheck` + `bun run build` pass; agent-browser smoke on
  `/compare` default Liverpool, selector switch to Man City vs Hull, URL
  `?game=man-city-vs-hull`, direct deep link, switch back to Liverpool, outcome switch,
  venue A/B switch, event zoom, heatmap toggle, 10 metric charts + 2 heatmap canvases,
  no console errors; `docs/er-diagram.md` absent. Commit: pending human commit

## Key constants / config

- Games come from `data/processed/index.json`: `man-city-vs-hull` (match 2645352,
  Manchester City vs Hull City) and `liverpool-vs-tottenham` (match 2645351, Liverpool
  vs Tottenham Hotspur).
- Comparison default game remains `liverpool-vs-tottenham`; query parameter `game`;
  route `/compare`.
- Man City metadata: n_seconds 8721, final score 2–1, kickoff/sec phases present,
  default venues polymarket/hyperliquid available.
