# ADR 0008 – Move static computations from Vue to Python prep

- Status: accepted – implemented in spec 008 (T1–T8)
- Date: 2026-12-25
- Branch: `spec/008-move-computations-to-python`
- Related spec: `spec/008-move-computations-to-python.md`
- Supersedes in part: ADR 0002 decision 1 (browser-side touch spread / slippage-from-mid /
  heatmap bins)

## Context

Static, view-independent derivations lived in Vue (`compareCharts.ts` slip-from-mid math,
`charts/table.ts` last-update-age scan, `compareHeatmap.ts` `rowNotionalBins`, running-score
loop in `shared/compare.ts`, score-stretch reprojection, warning synthesis from
`instruments` in `Warnings.vue`). Each formula therefore existed once in the browser and a
second, implicit copy had to be kept in mind on the prep side. Spec 008 moves each formula
to `apps/prep` exactly once; the browser keeps only window/interaction/render work.

## Decisions

1. **Scalar columns in every processed parquet row** (`null` when the row has no book):
   `touch_spread_c`, `buy_slip_from_mid_<10|100|1000>_c`, `sell_slip_from_mid_<10|100|1000>_c`
   (Float32), `n_bid_levels` / `n_ask_levels` (Int32, levels with price > 0 and size > 0),
   and `last_update_age_s` (Int32, computed per 1 s grid row — the one exception to
   forward-fill: a gap resets the run to `null`, the next book row restarts at 0).
   The aggregate pseudo-venue gets the same columns from its merged levels.
2. **Heatmap bins precomputed per side**: `heat_bins_bid_usd` / `heat_bins_ask_usd`,
   dense `List<Float32>` × 101 (1¢ bins 0–100, notional $ = price_c/100 × shares),
   `null` with no book, all-zero list for an empty book, carried unchanged by
   forward-fill like the depth lists. Chosen over the profiled alternatives (spec 008
   profile): combined bins (+39%) lose the bid/ask split irreversibly; per-side bins cost
   only +0.26 MB more across both games (+41%); sparse index+value lists (+43%) and
   whole-dollar rounding (+32%, zeroes sub-$0.50 bins the log alpha still shows) were
   rejected. Cell colour may differ from the old combined bin only where a bid and an ask
   level shared a bin — the one sanctioned parity exception.
3. **`meta.json` carries the rest**: `phases` (kickoff / half-time / second-half /
   full-time seconds or `null`), per-event running `home_score` / `away_score`,
   `score_stretches` (constant-score segments clipped to [kickoff, full_time]),
   per-venue `outcomes_available`, and fully-resolved
   `"${slug}: ${outcome} market not ingested"` warnings (deduped). Every pre-existing
   meta field is unchanged.
4. **Vue deletes the moved derivations** (`slipFromMid` math → thin column accessor,
   `sameBookState`/`getLastUpdateAges`, `rowNotionalBins`, running-score loop,
   `buildScoreStretches` reprojection, `Warnings.vue` synthesis from `instruments`).
   Presentation stays in Vue: score-stretch colours/labels, sampling, quantile domains,
   ticks, scales, canvas, playback, hover plumbing. Heatmap hover additionally shows
   bid/ask/total level counts from `n_bid_levels` / `n_ask_levels` sampled at the hovered
   second (`null` renders "—"); `heatmapReadoutWidthPx: 136` still fits.
5. **No dual-path fallback.** Vue reads the new columns/fields only; `data/processed` is
   regenerated once (T5 data, re-verified in T8).
6. **Operational note (prep memory).** A full `prep build` OOMs in this 4 GB cgroup
   (exit 137) while building Liverpool, and even a single Liverpool outcome OOMs with
   Polars' default thread count. The working recipe is per game×outcome with
   `POLARS_MAX_THREADS=1 RAYON_NUM_THREADS=1`. Per-outcome builds each rewrite
   `index.json` with just that one game, so the committed two-game `index.json` must be
   restored/retained (T8 regenerated to a temp dir and verified byte-identical output
   rather than overwriting `data/processed`).
7. **Dead-code sweep (T8).** Confirmed gone: `sameBookState`, `getLastUpdateAges`,
   `rowNotionalBins`, `buildScoreStretches`, Vue warning synthesis from `instruments`.
   Removed from Vue types: `VenueMeta.instruments` and `GameMeta.team_names` (zero read
   sites; prep still emits both fields in `meta.json` — `output.py:build_meta` — Vue just
   no longer models them, and the JSON loader casts, so runtime is unaffected). Removed
   unused token exports: `COMPARE_LAYOUT`, `SLIDER_STEP`,
   `LOW_DATA_MIN_ACTIVE_SECONDS` (prep's 300 s threshold is now the single source),
   `ThemeTints`. `slipFromMid` / `isSlipUnfillable` remain as internal accessors in
   `compareCharts.ts` (no external callers; kept, not dead).
8. **`docs/er-diagram.md` absent/unchanged**, per the ADR 0002/0004/0005/0006 precedent;
   the processed schema change is recorded here and in `output_schema()` / `grid.py`.

## Profile and size audit

Profile method and variant table: spec 008 (measured 2026-12-25 on the then-current
2 games / 6 files / 453,778 rows; decision: per-side dense bins, v2).

Before sizes below are from `git show 0aed086^:<path>` (the last tree before the T5 data
regen in `0aed086` — identical to the spec profile's "current" column); after sizes are
the regenerated `data/processed` on disk (HEAD).

| File | Before | After | Δ | Δ% |
|---|---|---|---|---|
| `liverpool-vs-tottenham/home.parquet` | 2.826 MB | 4.323 MB | +1.497 MB | +53.0% |
| `liverpool-vs-tottenham/draw.parquet` | 2.404 MB | 3.672 MB | +1.268 MB | +52.8% |
| `liverpool-vs-tottenham/away.parquet` | 2.209 MB | 3.371 MB | +1.162 MB | +52.6% |
| `man-city-vs-hull/home.parquet` | 1.988 MB | 2.976 MB | +0.987 MB | +49.7% |
| `man-city-vs-hull/draw.parquet` | 1.894 MB | 2.837 MB | +0.944 MB | +49.8% |
| `man-city-vs-hull/away.parquet` | 1.180 MB | 1.762 MB | +0.582 MB | +49.3% |
| **Total (6 files)** | **12.501 MB** | **18.941 MB** | **+6.440 MB** | **+51.5%** |

(Bytes: 12,501,434 → 18,941,403.) Against the profile's v5 expectation (18.47 MB,
+48%): actual is +51.5% — close; the profile measured `last_update_age_s` as a constant
placeholder, and its real entropy accounts for the difference (flagged in spec 008).

## Flows

```
prep: canonical books -> grid metrics (scalars, age, heat bins) -> parquet (29 cols)
      timeline/config -> meta.json (phases, running score, stretches, availability, warnings)
web:  parquet/meta -> window sampling, quantiles, ticks, scales (Vue)
      heatmap cells from heat_bins_* with log alpha; hover adds level counts
```

## Verification (T8)

- Regeneration: full `prep build` OOM'd (exit 137, Liverpool) in the 4 GB cgroup.
  Per game×outcome with `POLARS_MAX_THREADS=1 RAYON_NUM_THREADS=1` all 6 builds passed
  validation (`mismatches=0`). Output regenerated to `/tmp/opencode/008/gen-per` is
  **byte-identical** (sha256) to committed `data/processed` for all 6 parquet files and
  both `meta.json` files; the temp dir's single-game `index.json` is the expected
  per-outcome artifact — committed two-game `index.json` retained byte-identical.
  New columns verified present (29 columns incl. `touch_spread_c`, `*_slip_from_mid_*`,
  `n_*_levels`, `last_update_age_s`, `heat_bins_*_usd`); meta `phases`, running scores,
  `score_stretches` (final segment = final score 2–1 both games), `outcomes_available`,
  and `limitless: draw market not ingested` warnings verified.
- `cd apps/prep && uv run pytest` — 35 passed.
- `cd apps/web && bun run typecheck && bun run build` — pass.
- `agent-browser` smoke (own session `t8-008`, `vite preview` on 5228 serving the
  regenerated data, 1440×900): both routes (`/`, `/compare`,
  `?game=liverpool-vs-tottenham&outcome=home&t=4000`) × light/dark via
  `set media` — `data-theme` correct, "home book loaded, 78,588 rows", heatmap present
  (2 canvases on `/compare`), **no console errors and no page errors** in any
  combination. Screenshots: `/tmp/opencode/008/t8-home-light.png`,
  `t8-home-dark.png`, `t8-compare-light.png`, `t8-compare-dark.png`.

## Consequences / risks

- Processed data grows +51.5% (12.50 → 18.94 MB for the current 2 games); a 3-outcome
  page load is ~9.7 MB for Liverpool. Decoded browser heap grows by 202 floats per
  retained row — checked interactively in T6 (scrubbing the full window), no wedging.
- Each formula now lives once, in Python, with pytest coverage in `apps/prep`; Vue
  behaviour changes can no longer silently diverge from prep.
- Prep builds in constrained environments need the per-outcome, single-thread recipe
  above until/unless the grid builder's memory peaks are tamed.
