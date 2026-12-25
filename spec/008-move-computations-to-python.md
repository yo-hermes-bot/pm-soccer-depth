# 008 – Move computations from Vue to Python prep (incl. heatmap bins + level counts)

- Status: complete, awaiting human review – 2026-12-25 (branch `spec/008-move-computations-to-python`, stacked on `spec/007-ui-consistency`)
- Owner: human
- Executor: orchestrator (Muse Ember 1.1) with one fresh subagent per task (`openrouter/meta/muse-ember-1.1`)
- GitHub: epic #67, tasks in the TODO list
- Zero code in this spec – pseudo code only.
- ADR: `docs/adr/0008-move-computations-to-python.md` (written in T8)
- Profile script/outputs (throwaway, not committed): `/tmp/opencode/profile_heatmap.py`, `/tmp/opencode/profile_out/`

## Overall task

Move static, view-independent computations out of the Vue app into `apps/prep`, so each
formula lives once, in Python, and the browser only does window/interaction/render work:

1. Scalar columns: touch spread, slip-from-mid (×6), bid/ask level counts, last-update age.
2. Heatmap: precompute per-side 1¢ notional bins per row in parquet (measured below).
3. `meta.json`: phase seconds, per-event running score, score stretches, per-venue outcome
   availability, fully-resolved "market not ingested" warnings.
4. Vue: delete the moved derivations; keep only window-dependent work (sampling, quantiles,
   ticks, scales, hover, playback, canvas, formatting, export).
5. Heatmap hover additionally shows bid/ask/total level counts at the hovered second.

Parity rule: every moved computation must reproduce the current Vue result exactly
(except heatmap cell colour where a bid and ask level share a bin, see T6).

## Profile: heatmap storage cost (measured 2026-12-25)

Method (pseudo): take existing `data/processed/<game>/<outcome>.parquet` (2 games, 6 files,
453,778 rows), mirror Vue `rowNotionalBins` exactly (bin = clamp(floor(price_c),0,100),
notional_usd = price_c/100 × shares, skip price/size ≤ 0), rewrite with the same zstd
settings to /tmp, compare file sizes. Rewriting unchanged reproduces original size exactly.

| Variant | Total (6 files) | Δ vs current 12.50 MB |
|---|---|---|
| Current parquet (v0) | 12.50 MB | — |
| + combined bins, `List<Float32>` ×101 (v1) | 17.36 MB | +4.85 MB (+39%) |
| + per-side bins, 2× `List<Float32>` ×101 (v2) | 17.61 MB | +5.11 MB (+41%) |
| + sparse bins (idx `List<UInt8>` + `List<Float32>`) (v3) | 17.87 MB | +5.37 MB (+43%) |
| + combined bins rounded to nearest $ (v4) | 16.44 MB | +3.94 MB (+32%) |
| v1 + all new scalar columns (v5) | 18.47 MB | +5.97 MB (+48%) |

- Per-file increase (v1): +0.36…+1.19 MB (+31…+42%). Compare page loads 3 outcomes:
  Liverpool 7.44 MB → ~9.7 MB with per-side bins.
- Occupied bins/row: mean 22–34, median 12–20, p95 66–86 — yet sparse (v3) is *larger*
  than dense lists. Zeros compress well; rejected.
- Rounded bins (v4) save ~0.9 MB total but zero-out sub-$0.50 bins that the log alpha
  still shows; rejected.
- **Decision: per-side dense `List<Float32>` (v2).** Costs only +0.26 MB over combined
  across both games (+41% vs +39%) and loses no information (combined sums are
  irreversible). Scalar move (v5−v1) adds ~+1.1 MB total (~+0.2 MB/file; age column
  measured as constant placeholder, real entropy slightly higher).
- Level counts per row (for hover): bid mean 7.5–30.3 (max 160), ask mean 14.0–32.0
  (max 157), total mean 38–49 (max 238).
- Risk to verify in T6/T8: decoded browser heap grows by 101/202 numbers per retained
  row. On-disk cost is known (+41%); in-page memory/perf must be checked in browser.

## Adjacent tasks (out of scope)

- No visual redesign, no new metrics beyond parity moves + level-count hover items.
- Keep in Vue (view-dependent by nature): playback loop, seek/window/zoom/drill ranges,
  quantile domains + series sampling + axis ticks, canvas/SVG scales & paths, hover
  plumbing, depth-domain choice, cumulative curves for the displayed snapshot,
  clock/format functions, theme, URL state, MP4 export.
- No server, no runtime dependency, no router. Python stays offline prep.
- No dual-path fallback: Vue reads new columns only; processed data is regenerated (T8).
- Never edit `PLAN.md`. Never merge a PR. Only the human commits (unless `@exec_spec_push`).

## Rules for every task

- Read this spec, `AGENTS.md`, ADR 0002 (browser-computation decision this spec reverses
  for the moved items) first. Do only your task. Function before polish; no theme work.
- Python: formulas in `apps/prep/src/prep/metrics.py` (scalars) / a new heatmap-bins
  helper next to it; schema in `grid.py` (`GRID_SCHEMA`/`METRIC_COLUMNS`) and
  `output.py` (`output_schema`); `meta.json` additions in `output.py:build_meta`.
  Aggregate venue (`all`) gets the same columns computed from its merged levels.
- Vue: delete code its task makes unused. Tokens stay in `shared/constants.ts`.
- Finish Python tasks with `uv run pytest` in `apps/prep` (update goldens deliberately,
  note why). Finish Vue tasks with `bun run typecheck && bun run build` in `apps/web`
  plus an `agent-browser` smoke (no console errors), screenshots in `/tmp/opencode/008/`.
- Record baseline screenshots/values *before* the Vue switch-over task that needs them.
- If blocked by something this spec does not cover, stop and report. Do not improvise.
- Report: files changed, what was verified and how, anything not done.

## Schema changes (pseudo-code only)

### Parquet — new columns, every row (null when the row has no book)

- `touch_spread_c: Float32` = best_ask_c − best_bid_c (null if either null).
- `buy_slip_from_mid_<10|100|1000>_c: Float32`
  = |best_ask_c − mid_c| + buy_slip_<size>_c (null if any input null).
- `sell_slip_from_mid_<10|100|1000>_c: Float32`
  = |best_bid_c − mid_c| + sell_slip_<size>_c (null if any input null).
- `n_bid_levels: Int32`, `n_ask_levels: Int32`
  = count of levels on that side with price > 0 and size > 0 (null if no book row).
- `last_update_age_s: Int32` — per venue/outcome sequence over the 1 s grid:
  - no book at t → null, and the "previous row" resets;
  - first book row after a gap/start → 0;
  - else if best_bid_c, best_ask_c and all four level lists equal previous row → age+1;
  - else → 0.
  (Mirrors Vue `sameBookState`/`getLastUpdateAges` in `charts/table.ts`.)
- `heat_bins_bid_usd: List<Float32>` (length 101), `heat_bins_ask_usd: List<Float32>` (101)
  - per level: price_c = px_micros/10_000, shares = sz_micros/1_000_000, skip px≤0 or sz≤0;
  - bin = clamp(floor(price_c), 0, 100); bin += (price_c/100) × shares;
  - null when the row has no book; all-zero list when the book is empty.
  - bins are a per-snapshot property → computed where metrics are (forward-fill carries
    them unchanged, exactly like depth lists). Age is the exception: it is per grid row.

### meta.json — new fields

- `phases: {kickoff_sec, half_time_sec, second_half_sec, full_time_sec}` — int seconds
  (`t_sec` of the phase event) or null when that event is absent.
- `events[]` gains `home_score`, `away_score` — running score *after* this event, walking
  events in stored order; a GOAL increments its side (side from team_id vs home/away ids,
  as `derive_score` does today); other events carry the score forward.
- `score_stretches: [{from_sec, to_sec, home, away}]` — segments of constant score
  clipped to [kickoff, full_time]; pre-kickoff goals count toward the first segment;
  goals after full time are ignored (mirrors Vue `getScoreStretches`).
- `venues[]` gains `outcomes_available: {home, draw, away}` — true iff that venue has a
  non-empty instrument for the outcome; aggregate `all` is true for all.
- `warnings` gains one `"${slug}: ${outcome} market not ingested"` per unavailable
  venue/outcome (deduped); Vue no longer synthesises these from `instruments`.

### Vue consumption after the moves

- Compare charts read `touch_spread_c` / `*_slip_from_mid_*_c`; delete `slipFromMid` math.
- Metrics table reads `last_update_age_s`; delete `sameBookState` scan in `charts/table.ts`.
- Heatmap reads `heat_bins_bid_usd`/`heat_bins_ask_usd` per sampled second; delete
  `rowNotionalBins`. Window sampling, auto-range (mids ±8¢), and log-alpha normalisation
  stay in Vue: window max = max over sampled columns of (bid[p]+ask[p]);
  alpha_side[p] = min(1, (log1p(bin)/log1p(winMax))² × 2.2), drawn in bid/ask colour.
- Heatmap hover: per-column level counts sampled at the same second as the column mid;
  readout items = Mid (existing) + Bid levels + Ask levels + Total levels;
  null counts render "—". Check readout width token (`heatmapReadoutWidthPx: 136`)
  still fits; widen the token only if it overflows.
- Events/score read meta fields; delete running-score loop (`shared/compare.ts`)
  and stretch reprojection (`shared/matchTimeline.ts:buildScoreStretches`).
  Stretch *colours* (leader/draw) stay Vue presentation.
- Venue availability reads `outcomes_available`; warnings render meta warnings filtered
  to the current outcome by suffix. Delete Vue-side synthesis in `Warnings.vue`.

## Key constants

- Heatmap bins: 101 bins (0–100¢), Vue canvas 700×200, alpha scale 2.2, auto-pad 8¢ — unchanged.
- Slippage sizes: $10/$100/$1000 (existing `SLIPPAGE_SIZES_USD`).
- Expected size after all moves: ~+48% total (12.50 MB → ~18.5 MB for current 2 games).

## TODO list

- [x] **T1 – Python scalar columns (touch spread, slip-from-mid, level counts).**
  - Add the 9 columns above to snapshot metrics + schema; aggregate inherits automatically.
  - Human verifier: `uv run pytest` passes; prep on a sample game writes rows where
    hand-checked values match the pseudo formulas (incl. one null case: missing mid ⇒
    slip-from-mid null but touch spread present).
  - Issue: #68 · Commit: a2471f9

- [x] **T2 – Python `last_update_age_s`.**
  - Compute per grid row in venue t-order (and aggregate sequence); null resets the run.
  - Human verifier: fixture grid with unchanged/changed/gap seconds yields ages
    0,1,2,0,null,0 as specified; pytest passes.
  - Issue: #69 · Commit: 0326cc0

- [x] **T3 – Python heatmap bins (`heat_bins_bid_usd`, `heat_bins_ask_usd`).**
  - Binning exactly as pseudo above, incl. forward-fill carry and aggregate merged levels.
  - Human verifier: pytest passes (edge cases: 0.9¢→bin 0, 100.0¢→bin 100, two levels in
    one bin sum, ≤0 levels skipped, empty book → zero list); regenerated file sizes match
    the profile table within ±3 points per file and are printed in the report.
  - Issue: #70 · Commit: 498ffb8

- [x] **T4 – Python meta.json additions (phases, running score, stretches, availability, warnings).**
  - Implement pseudo above in `build_meta`; keep every existing field unchanged.
  - Human verifier: pytest passes; diffed `meta.json` for an existing game shows stretches
    whose final segment equals the known final score, `outcomes_available` false exactly
    for venues missing that outcome's instrument, and no duplicated warnings.
  - Issue: #71 · Commit: 95a9a19

- [x] **T5 – Vue consumes scalars (compare charts + metrics table).**
  - Baseline screenshots first. Switch `compareCharts.ts` and `charts/table.ts` to the new
    columns; delete the moved derivations.
  - Human verifier: `/compare` charts and `/` table values visually identical to baseline;
    typecheck/build pass; browser console clean.
  - Issue: #72 · Commit: 0aed086

- [x] **T6 – Vue consumes heatmap bins; hover shows level counts.**
  - Baseline heatmap screenshot + a hover screenshot first. Read bins, per-side colours,
    same alpha scale; add Bid/Ask/Total level-count hover items from `n_bid_levels` /
    `n_ask_levels` (null → "—").
  - Human verifier: heatmap matches baseline except cells where bid+ask shared a bin;
    hovering shows counts equal to the book's level counts at that second (spot-check
    against the ladder/depth panel or prep inspect output); readout does not overflow
    the panel; typecheck/build pass, console clean, in-page memory not obviously wedged
    after scrubbing the full match window.
  - Issue: #73 · Commit: a675e90

- [x] **T7 – Vue consumes meta additions.**
  - Events/score/stretches/phases/availability/warnings from `meta.json`; delete moved logic.
  - Human verifier: both routes match baseline (timeline score stretches, compare event
    scores, greyed unavailable venues, warnings panel); typecheck/build pass.
  - Issue: #74 · Commit: ce16319

- [x] **T8 – Regenerate data, size audit, docs.**
  - Regenerate `data/processed` for all games; print before/after sizes vs profile table.
  - Sweep for dead Vue code (moved helpers, unused types/tokens). Check whether
    `docs/er-diagram.md` needs the new columns; write ADR 0008 with decisions + profile.
  - Human verifier: size table in report vs profile (≈+48% total expected); both routes
    load regenerated data with no console errors, light and dark; pytest + typecheck +
    build pass.
  - Issue: #75 · Commit: 67bbc5a
