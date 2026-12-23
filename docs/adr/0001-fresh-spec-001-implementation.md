# ADR 0001 – Fresh spec 001 implementation and architecture

- Status: accepted
- Date: 2026-12-23
- Branch: `spec/001-soccer-depth-visualizer-v2`
- Related spec: `spec/001-soccer-depth-visualizer.md`

## Context

Spec 001 describes a local-first visualizer for prediction-market order-book depth
during two Premier League matches. An earlier implementation existed on a separate
spec 001 branch; this work is intentionally a fresh implementation created from
`main`, ignoring that branch and reusing none of its source.

The data is static: raw ingest parquet snapshots (`book_*.parquet`) and Premier League
event timelines are converted offline into per-game/per-outcome parquet files and
`meta.json`; the browser loads and renders those artifacts.

## Decisions

### 1. Prep pipeline (`apps/prep`)

- Python 3.11+ `uv` project using Polars and pytest. A root `games.toml` maps the two
  in-scope games to ingest configs and timeline JSON; Brentford–Newcastle is excluded.
- CLI commands: `prep inspect` (dry-run canonical-book report), `prep sample` (dry-run
  grid/metric spot-check) and `prep build` (full build + validation). All default paths
  resolve from the repo root so commands work from the root or `apps/prep`.
- Canonicalization keeps only the Yes book:
  - hyperliquid: `#<id>0`;
  - polymarket: even token in each configured Yes/No pair;
  - virtual pair venues (`pascal`, `magicmarkets`, `predictfun`, `sxbet`, `limitless`,
    `pred`): first row of each arrival-order Yes/No pair, with seq/timestamp/mid-sum
    validation warnings.
- Timestamp source is `ts_exchange_ms` when positive, otherwise `ts_recv_ms` (sxbet).
  Rows are bucketed to 1-second `floor(t/1000)` buckets keeping the last row, then
  forward-filled per venue over the inclusive window `[kickoff − 30 min, fulltime + 30 min]
  ∩ [first book, last book]`.
- Metrics (`mid`, spread, buy/sell slippage at $10/$100/$1000, 5c liquidity, raw depth
  levels) are computed once in Python. The aggregate pseudo-venue `all` is a per-second
  merged book summing sizes at identical prices; it is always the last venue index.
- Output contract: zstd parquet with `t` Int32, `venue` Int8, Float32 metrics and
  List<Int64> depth; `meta.json` carries game metadata, `team_names`, score, events and
  warnings; `index.json` lists games. Draw rows omit limitless because no draw market was
  configured/ingested (its rows are absent from `draw.parquet`).
- Validation checks row coverage, mid bounds, non-negative sizes, price ordering,
  flags crossed books without dropping them, and samples aggregate level-size equality.
  Committed processed data is ~12 MB (constant ~6 MB would require dropping full depth
  or a different encoding; contract kept).

### 2. Frontend (`apps/web`)

- Vue 3 + TypeScript + Vite + Pinia run with Bun. `hyparquet` +
  `hyparquet-compressors` decode the nested-list parquet in the browser; the full file
  is fetched once per outcome and cached. Nested list support was verified against the
  committed data.
- A small Vite plugin serves `data/processed` at `/data` in dev and copies it into
  `dist/data` on build, keeping the web app self-contained without duplicating data.
- State is split into Pinia stores:
  - `game`: processed index/meta/outcome frame loading and request race guards;
  - `playback`: animation loop, slider/view range, speed, pause/restart semantics;
  - `filters`: drill-down event/range, venue order & visibility, depth x-domain/log.
- Drill-down sets the view range to `[event − 10 min, event + 10 min] ∩ window`, pauses,
  seeks to the event, narrows the slider and walk-chart x/y domains, and computes
  dotted pre-event median baselines per 1c bin from `[event − 10 min, event)` on demand.
- Depth chart uses linear stacked venue areas by default with aggregate outline; log
  mode switches to unstacked venue lines + aggregate on a log scale. Depth data is looked
  up through cached per-second indexes; walk datasets are typed arrays computed once per
  frame/venue set.
- Low-data venues (`limitless`, `pred`) are hidden by default but toggleable. The
  aggregate is fixed across all venues with data for v1 (per spec), so stale low-data
  books can make the aggregate quote crossed; crossed books are kept/flagged.
- Theme values are single-source-of-truth tokens in `src/shared/constants.ts`, mapped to
  CSS custom properties in `src/shared/theme.ts`. Local bundled fonts are Archivo
  Variable (UI/display) and JetBrains Mono Variable (numeric/data). Core palette follows
  the spec; venue colors use the Okabe-Ito palette. Visual direction is a match-day
  scorecard/order-book terminal: dossier rail + unified instrument console.

## Flows

### Prep flow

```
games.toml + ingest_config/*.toml + timeline JSON + book_*.parquet
  -> parse configs + canonical Yes rows + pair validation
  -> window + 1s bucket + forward-fill per venue + per-snapshot metrics
  -> aggregate merged book per second
  -> validate + write data/processed/<game>/{home,draw,away}.parquet + meta.json
  -> write data/processed/index.json
```

### Replay flow

```
index.json -> select game -> meta.json + <outcome>.parquet (hyparquet)
  -> Pinia stores -> Playback slider advances t (speed = match s / real s)
  -> DepthChart + 9 WalkCharts + MetricsTable read rowAt(venue, t)
  -> Timeline events / markers can enter drill-down (narrow view range + baselines)
```

## Verification

- `uv run --project apps/prep pytest` covers canonicalization, grid/window, metric
  formulas, aggregate merging, output schema/meta/validation and CLI smoke tests.
- `cd apps/web && bun run typecheck && bun run build` emits `dist/` with processed data
  copied under `dist/data`.
- Browser verification (`agent-browser`) covered game switching, playback, drill-down
  enter/exit/reset, venue toggles/drag reorder, outcome switching/warnings, depth
  controls, desktop and ~800px layouts, and no console errors.

## Consequences / open risks

- Committed processed data is ~12 MB.
- Fixed aggregate includes low-data venues; no staleness cap or aggregate recomputation
  on venue toggles (out of scope per spec).
- Player names are not resolved from `playerId`; timeline shows IDs only where needed.
- Baselines are computed in the browser when a drill-down is entered (~1.2k seconds ×
  101 bins per target); acceptable for the two games.
