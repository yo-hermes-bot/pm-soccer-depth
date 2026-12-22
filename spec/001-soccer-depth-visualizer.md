# 001 – Soccer Prediction-Market Depth Visualizer

- Status: planned – grill complete 2026-12-22
- Owner: human
- Executor: agent, task by task, only with explicit permission per AGENTS.md
- Zero code in this spec – pseudo code only.

## Overall task

Build a local-first web app that replays the order book of prediction markets during two
Premier League matches, synchronized with the match event timeline:

- 1:3 split: left pane = match metadata, timeline, venue list, reset; right pane = playback
  bar and charts (depth, slippage, spread, liquidity, price, table).
- Data is static: a Python prep step converts the raw ingest parquet into per-game/per-outcome
  parquet; the Vue frontend only loads and renders (no business logic in the browser).

## Adjacent tasks (related, out of scope for this spec)

- Brentford–Newcastle (match 2645347): no book data was ingested – excluded.
- Player names in the timeline (only `playerId` exists today).
- Recomputing the aggregate when venues are toggled (aggregate is fixed for v1).
- Staleness cap for forward-filled books.
- Halftime auto-skip.
- Other market types (totals, cards, correct score).
- No-side books / cross-venue arbitrage detection.
- Deployment/hosting and mobile layout.

## Data sources

- Order books: `data/ingested_data/parquet/book_*.parquet` (schema v2, full depth; see
  `docs/parquet.md`). `orders_*` (bot, top-20, 02:30–08:24, 2 venues) is **ignored**.
  - 456 files, 3.03M rows, 159 MB, 2026-12-19 12:30–19:25 UTC.
  - Prices/sizes are fixed-point micros ($1.00 = 1_000_000).
  - Yes/No outcome is not stored as a column.
- Match timelines: `data/timeline/<matchId>/<slug>.json` (PL events, wall-clock UTC).
- Ingest configs: `data/ingest_config/<game>.toml` (instrument ids and outcome order).

## Games in scope

| game | match id | timeline | kickoff (FIRST_HALF_START) | fulltime (SECOND_HALF_END) | book data |
|---|---|---|---|---|---|
| man-city-vs-hull | 2645352 | `data/timeline/2645352/…` | 15:01:42.735Z | 16:58:57.072Z | 14:39:26–17:01:06 |
| liverpool-vs-tottenham | 2645351 | `data/timeline/2645351/…` | 17:30:10.992Z | 19:23:13.681Z | 12:30:15–19:25:42 |

- Outcome labels come from the configs (e.g. `Man City / Draw / Hull`).
- `teamId → team name` is not in the timeline JSON; resolve once from the PL match page
  and store in `meta.json` (finish score cross-checked the same way).

## Architecture

```
data/ingested_data/parquet  ──┐
data/ingest_config/*.toml    ──┤ apps/prep (uv, polars) ──> data/processed/<game>/<outcome>.parquet
data/timeline/*.json        ──┘                              data/processed/<game>/meta.json
                                                                    │
                                                          apps/web (Vue 3 + TS + d3)
                                                          Bun + Vite, Pinia, hyparquet
```

- `apps/prep`: uv Python project (polars, pytest; stdlib `tomllib`, `json`).
- `apps/web`: Vue 3 + TypeScript + Vite, run with Bun; d3 modular imports; Pinia.
- Generated data is committed (`data/processed/`, ~6 MB).

## Prep pipeline

CLI shape (pseudo):

```
prep build --games games.toml --parquet data/ingested_data/parquet --timeline data/timeline --out data/processed
prep inspect --game <slug> ...        # dry-run report, writes nothing
```

`games.toml` maps: game slug → ingest config path, match id, timeline path, team names.

Steps:

1. Parse each game's ingest config into `(venue, outcome, instrument, pair-rule)` rows.
2. Scan `book_*.parquet`, keep only instruments of the two games.
3. Canonicalize to the Yes book:
   - hyperliquid: coin `#<outcome_id>0` (suffix `0` = Yes, verified vs Pascal mid, corr 0.94).
   - polymarket: token at even index of each Yes/No pair in config order.
   - all other venues: rows arrive as Yes/No pairs sharing `seq`; first row in arrival order
     is Yes (verified: pair mid sums are exactly 1.0 for pascal, magicmarkets, limitless,
     pred, predictfun, sxbet).
   - The No book is discarded.
4. Assign time `t = ts_exchange_ms if > 0 else ts_recv_ms` (sxbet is always 0 → recv).
   Sort by `(t, ts_recv_ms)`.
5. Bucket: `sec = floor(t / 1000)`; keep the last row per `(venue, outcome, sec)`.
6. Build the 1-second grid over the window and forward-fill per venue:
   - kickoff/fulltime from the timeline phase events;
   - target window = [kickoff − 30 min, fulltime + 30 min];
   - window = target ∩ [first book ts, last book ts], whole seconds;
   - grid `t = 0 … n_seconds−1` (relative), null before a venue's first snapshot.
7. Compute metrics per venue (below).
8. Compute the aggregate pseudo-venue `all` = merged book per second: explode levels of
   all venues with data, group by `(side, price_micros)`, sum sizes. Same metrics.
9. Write `<outcome>.parquet` and `meta.json`; run validation; print the report.

Pseudo code – average fill price:

```
walk(levels, usd):                 # levels sorted best-first
  remaining = usd
  cost = 0; shares = 0
  for (price, size) in levels:
    notional = price * size
    take = min(remaining, notional)
    cost += take
    shares += take / price
    remaining -= take
    if remaining == 0: break
  if remaining > 0: return null    # not fillable
  return cost / shares            # average execution price
```

## Metric definitions (all computed in Python)

- `mid_c = (best_bid + best_ask) / 2` in cents; null if either side is empty.
- `spread_10_c = walk(asks, $10) − walk(bids, $10)` in cents; null if either side can't fill.
- `buy_slip_s_c = walk(asks, $s) − best_ask` in cents; null if not fillable.
- `sell_slip_s_c = best_bid − walk(bids, $s)` in cents; null if not fillable.
  - `s ∈ {10, 100, 1000}` USD.
- `liq_5c_usd = Σ price × size` over both sides for levels with `|price − mid| ≤ 5c`, in $.
- Depth curve: raw levels per side (cumulative sums are computed in d3 at render time).
- Drill-down median baseline: for each 1c price bin, the median cumulative notional over the
  seconds in [event − 10 min, event); computed per venue and for the aggregate.

## Output contract

`data/processed/<game-slug>/<outcome>.parquet` (`outcome ∈ home | draw | away`), one row per
`(second, venue)`, zstd-compressed, sorted by `(venue, t)`:

| column | type | unit |
|---|---|---|
| `t` | Int32 | seconds since window start |
| `venue` | Int8 | index; mapping in `meta.json`; aggregate = last index |
| `mid_c` | Float32 | cents |
| `best_bid_c` / `best_ask_c` | Float32 | cents |
| `spread_10_c` | Float32 | cents |
| `buy_slip_10_c` / `buy_slip_100_c` / `buy_slip_1000_c` | Float32 | cents |
| `sell_slip_10_c` / `sell_slip_100_c` / `sell_slip_1000_c` | Float32 | cents |
| `liq_5c_usd` | Float32 | $ |
| `bid_px_micros` / `bid_sz_micros` | List<Int64> | micros, descending price |
| `ask_px_micros` / `ask_sz_micros` | List<Int64> | micros, ascending price |

`meta.json` per game:

- game slug, match id, home/away team, date, kickoff/fulltime ISO, window start/end ISO,
  `n_seconds`
- final score `{home, away}`
- venues: `[{index, slug, label, low_data, instruments: {home, draw, away}, notes}]`
- `team_names: {teamId: name}`
- events: `[{ts_iso, t_sec, minute, period, type, tag, team_id, team_name, side, label, player_id}]`
- warnings (e.g. "limitless: draw market not ingested", "pred: low data")

Validation invariants (report warnings, don't silently drop):

- `mid_c ∈ [0, 100]` when present; sizes ≥ 0; bids descending, asks ascending.
- Crossed books are flagged (kept, not dropped).
- Row count = `n_seconds × n_venues`; every expected venue/outcome has a row per second.
- Aggregate level size at a price = sum of venue sizes at that price.

## Frontend

Layout (configurable via constants):

```
┌───────────────────┬──────────────────────────────────────────────────────────┐
│ game selector     │ [▶] [speed ▾]  ──slider with event markers──  [H|D|A]   │
│ match metadata    ├──────────────────────────────────────────────────────────┤
│ timeline          │ depth chart (price vs cumulative $; full width)          │
│ (collapsible)     ├────────────────────────┬─────────────────────────────────┤
│ venue list        │ buy slip 10/100/1000   │ sell slip 10/100/1000            │
│ (toggle + drag)   │ spread                 │ liquidity 5c                    │
│ reset             │ price                  │                                 │
│                   ├──────────────────────────────────────────────────────────┤
│                   │ table at slider time                                     │
└───────────────────┴──────────────────────────────────────────────────────────┘
```

Playback:

- speed = match seconds per real second; options 10/50/100/300/1000, default 100.
- play/pause (Space); at the end play restarts from the beginning; no loop.
- slider: 1 s resolution; dragging pauses and stays paused on release; match minute shown.
- event markers on the slider: goals and cards (colored), phases (kickoff/HT/FT) as bands;
  clicking a marker seeks.
- halftime is real time and shaded.

Drill-down:

- click a timeline event (or marker) → range = [event − 10 min, event + 10 min] ∩ window,
  slider jumps to the event, playback pauses.
- the drill range replaces the global range for slider and all charts.
- exit: click the same event again, the "× drilled" chip, or reset.

Charts:

- line charts: full faded line for context, bright segment up to the slider, moving dot at
  the head. Depth chart and table are live.
- depth chart: stacked areas per visible venue (linear $ default), aggregate outline always
  on; log toggle switches to unstacked lines + aggregate; x domain dropdown
  `5c | 10c | 15c | 20c | full[0:100] | bounded[5:95]`, fixed per outcome, default 15c.
- venue drag order = stack order; toggling a venue hides/shows it everywhere.
- table columns: venue | mid | spread | liq 5c | buy 10/100/1000 | sell 10/100/1000 |
  last update age; rows = venues + aggregate; not-fillable → ✕ on charts and
  "not fillable" in the table.
- outcome toggle `Home | Draw | Away` (team names): switching keeps time, pauses, loads
  that outcome's parquet; a venue with no data for the outcome is disabled with a warning.
- warnings: low-data badge (limitless, pred), limitless draw not ingested.

Reset defaults: full window, paused at start, outcome = home, all venues visible except
low-data ones, default order, 100×, linear depth, 15c domain, no drill.

Feature slices (`apps/web/src`):

- `shared/constants.ts` – every color, default, speed, domain, size, threshold (hot-swappable).
- `shared/types.ts` – meta/parquet types.
- `data/` – parquet loader behind an interface (hyparquet + hyparquet-compressors; fallback:
  snappy or build-time conversion), game/outcome loaders.
- `stores/` – `game`, `playback`, `filters` (Pinia).
- `charts/` – d3 primitives (scales, axes, cumulative depth, stacking).
- `features/` – `game-select`, `match-meta`, `timeline`, `venues`, `playback`,
  `outcome-toggle`, `depth-chart`, `walk-charts`, `metrics-table`, `warnings`.

## TODO list

Rules: each task ends in a human-verifiable state; function before theme; each new
integration is its own step; do not start a task before the human reviews the previous one.
Commit hashes are filled in after the human commits.

- [x] **T1 – Prep scaffold.**
  `apps/prep` uv project (polars, pytest), package layout, empty CLI entry point.
  Human verifier: `uv run --project apps/prep pytest` passes a placeholder test; `prep --help` prints commands.
  Commit: 16ef195
- [x] **T2 – Canonical book report (writes nothing).**
  Config→instrument mapping, Yes canonicalization, pair validation.
  Human verifier: `prep inspect` prints per game × outcome × venue row counts; brentford absent; limitless draw warning; low-data flags; sxbet fallback count shown.
  Commit: 52f9228
- [x] **T3 – 1 s grid + per-venue metrics (one game/outcome).**
  Window, bucketing, forward fill, mid/spread/liquidity/slippage.
  Human verifier: CLI prints ~10 sampled seconds; one second spot-checked by hand against raw parquet levels.
  Commit: e9f208d
- [x] **T4 – Aggregate pseudo-venue.**
  Merged book per second + same metrics.
  Human verifier: for a sampled second, aggregate level sizes equal the sum of venue sizes at the same price; aggregate best bid/ask bracketed by venue quotes.
  Commit: 757069a
- [x] **T5 – Full build + validation + commit data.**
  All games/outcomes → `data/processed/` + `meta.json`.
  Human verifier: `du -sh data/processed` ≈ 6 MB; validation report passes; `meta.json` contains both games, venues, events; files committed.
  Commit: 97a6efa
- [x] **T6 – Web scaffold.**
  Vue 3 + TS + Vite + Bun, Pinia installed, placeholder page.
  Human verifier: `cd apps/web && bun run dev` serves the placeholder.
  Commit: 2705d07
- [x] **T7 – Data loading + game selector + metadata.**
  hyparquet integration (first new dependency), `meta.json` loading, left-pane header.
  Human verifier: page lists both games; switching shows correct teams/date/kickoff/score.
  Commit: 869f1b2
- [x] **T8 – Playback engine.**
  Slider, play/pause, speed, match minute, event markers, Space bar.
  Human verifier: play advances the slider; speed dropdown changes the rate; markers seek.
  Commit: d153b87
- [x] **T9 – Depth chart.**
  Linear stacked areas + aggregate outline, bound to the slider.
  Human verifier: scrubbing redraws depth; values match the parquet for a sampled second.
  Commit: ba9fbe4
- [x] **T10 – Walk charts.**
  9 charts (buy 3, sell 3, spread, liquidity, price), venue lines + aggregate, progress dot.
  Human verifier: all 9 render and track the slider.
  Commit: c147160
- [x] **T11 – Metrics table.**
  Rows = venues + aggregate, all columns, ✕/not-fillable.
  Human verifier: table values equal chart dots at the same second; a not-fillable case shows ✕ and text.
  Commit: 623db91
- [x] **T12 – Drill-down + median baselines.**
  Event click → ±10 min, dotted median curves per venue and aggregate on depth.
  Human verifier: clicking a goal narrows all charts; dotted curves appear; all exit paths work.
  Commit: 33a7684
- [x] **T13 – Venue list: toggle, drag reorder, reset.**
  Human verifier: hiding a venue removes it from depth and line charts; reordering changes the stack; reset restores defaults.
  Commit: e317bca
- [x] **T14 – Outcome toggle, warnings, halftime shade, played-event highlight.**
  Human verifier: draw shows the limitless warning and disables it; switching outcome pauses and keeps time; halftime is shaded; played events are highlighted.
  Commit: d95df8f
- [x] **T15 – Depth controls.**
  Log toggle (unstacked + aggregate), domain dropdown with all 6 options.
  Human verifier: each domain option changes the x range; log mode matches the spec; choice survives scrubbing.
  Commit: 1cccbc5
- [x] **T16 – Theme pass.**
  Dark theme, colorblind-safe venue palette, typography, spacing – all values only in `shared/constants.ts`.
  Human verifier: editing a constant (e.g. a venue color, default speed) changes the app with no other file edits.
  Commit: 1305dac
- [x] **T17 – Tests, README, static build.**
  pytest golden fixture for metric formulas; README with commands.
  Human verifier: pytest green; `bun run build` emits `dist/`; README commands work from a clean checkout.
  Commit: 30aaa70

## Key constants / config

Prep:

- `WINDOW_PRE_MIN = 30`, `WINDOW_POST_MIN = 30`
- `BUCKET_MS = 1000`
- `SLIPPAGE_SIZES_USD = [10, 100, 1000]`
- `LIQ_RADIUS_C = 5`
- `DRILL_HALF_WINDOW_MIN = 10`
- `MICROS = 1_000_000`
- parquet compression: zstd

Web (`shared/constants.ts`):

- `SPEEDS = [10, 50, 100, 300, 1000]`, `DEFAULT_SPEED = 100`
- `DEPTH_DOMAINS = [5c, 10c, 15c, 20c, full[0:100], bounded[5:95]]`, `DEFAULT_DOMAIN = 15c`
- `LOW_DATA_MIN_ACTIVE_SECONDS = 300`
- `DEFAULT_OUTCOME = home`
- Venue palette (Okabe–Ito, colorblind-safe), reused in every chart:
  polymarket `#0072B2`, hyperliquid `#009E73`, pascal `#E69F00`, magicmarkets `#D55E00`,
  predictfun `#56B4E9`, sxbet `#CC79A7`, limitless `#F0E442`, pred `#999999`,
  aggregate `#FFFFFF` (dashed).
- Theme: background `#0B0E14`, panel `#131722`, text `#E6E6E6`, grid `#2A2F3A`,
  bid `#26A69A`, ask `#EF5350`.

## Notes and risks

- `ts_recv_ms` is worker-receipt time (queue delay not included); `ts_exchange_ms` can be
  stale for quiet books and is 0 for sxbet (fallback rule).
- Yes/No outcome is not a column; canonicalization relies on config order and pair
  position. Pairing was complete today (even counts), but a dropped row could break it.
- Coverage is uneven: polymarket and magicmarkets dominate the aggregate; limitless and
  pred are nearly empty; limitless has no draw market.
- Kickoff/fulltime come from timeline phase events, not official times.
- Score derivation must reconcile `GOAL` with `GOAL_DISALLOWED` / `VAR_GOAL_DISALLOWED`
  and be checked against the PL page.
- At 100× the halftime gap is ~9 s of dead animation (kept shaded by decision).
- hyparquet nested-list support must be validated in T7; fallback is a build-time
  data conversion behind the loader interface.
- Executed 2026-12-22: `data/processed` is 12 MB with zstd, not ~6 MB (the estimate
  assumed more repeated forward-filled books). Content and schema match the contract.
- The PL match page was not reachable from the execution environment; `teamId → name`
  was resolved in `games.toml` and cross-checked with the full-time market prices
  (home Yes mid ≈ 99.9c for both games, matching the derived 2–1 home wins).
