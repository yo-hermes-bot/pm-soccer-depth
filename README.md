# pm-soccer-depth

Visualizing the Orderbook Depth of different Prediction Markets during Soccer Games

We will visualize how prediction markets orderbook liquidity changes as the game stats and different game state changes occur.

We will analyze the following games:

1. Brentford vs Newcastle - [PL](https://www.premierleague.com/en/match/2645347/brentford-vs-newcastle-united) (excluded from the visualizer: no order-book data ingested)
2. Manchester City vs Hull City - [PL](https://www.premierleague.com/en/match/2645352/manchester-city-vs-hull-city)
3. Liverpool vs Tottenham - [PL](https://www.premierleague.com/en/match/2645351/liverpool-vs-tottenham-hotspur)

We will ingest data from:

1. Polymarket
2. Outcomes
3. MagicMarkets
4. SXBet
5. Pred
6. Limitless
7. Pascal
8. Predict Fun

## Layout

- `apps/prep` – Python prep pipeline (uv, polars): raw ingest parquet → `data/processed/`.
- `apps/web` – Vue 3 + TypeScript frontend (Bun, Vite, Pinia, d3, hyparquet).
- `data/processed/` – committed, generated replay data (parquet + `meta.json` + `index.json`).
- `data/` – raw inputs (ingest configs, timelines, raw parquet); git-ignored, not needed for the web app.
- `spec/` – specs; current ones are `spec/001-soccer-depth-visualizer.md`,
  `spec/002-comparison-page.md` (comparison replay page),
  `spec/003-uniform-theme.md` (shared theme across both routes),
  `spec/004-comparison-game-selector.md` (rail game selector and deep links) and
  `spec/005-unified-timeline-slider.md` (shared persistent timeline slider).
- `docs/` – schema references (`docs/parquet.md`) and ADRs.

## Commands

From the repository root:

```sh
uv run --project apps/prep pytest        # prep test suite (golden metric fixture)
cd apps/web
bun install
bun run dev                              # http://localhost:5173
bun run build                            # type-check + static build into dist/
bun run preview                          # serve dist/ locally (needs bun run build first)
bun run typecheck
```

Routes: `/` is the match depth visualizer and `/compare` is the venue comparison replay
page (ladders, depth curves, liquidity heatmap, metric charts, event zoom and MP4 export,
porting `claude.html` onto the processed parquet data). `/compare` defaults to Liverpool
vs Tottenham and its rail Game selector can switch to Manchester City vs Hull City; deep
links are supported via `?game=<slug>` (for example
`/compare?game=man-city-vs-hull`, see `spec/004-comparison-game-selector.md` and
`docs/adr/0004-comparison-game-selector.md`). Both routes share one uniform theme: the
comparison light/dark palette (following `prefers-color-scheme`), match-depth typography
(Archivo Variable + JetBrains Mono Variable) and the match-depth rail + console + notes
shell (see `spec/003-uniform-theme.md` and `docs/adr/0003-uniform-theme.md`). Both
routes use the same shared timeline slider (`apps/web/src/shared/TimelineSlider.vue`):
a phase-colored bar with event markers, `KO / HT / 2H / FT` phase seek labels and a
seconds clock bubble, pinned at the top of the right console while scrolling (see
`spec/005-unified-timeline-slider.md` and `docs/adr/0005-unified-timeline-slider.md`).
On `/compare`, the slider omits the descriptive phase-band label row, the window
selection uses neutral `--color-text` styling, and score stretches are colored by
score state—draw grey, home lead teal, away lead violet (see
`spec/006-compare-slider-polish.md` and `docs/adr/0006-compare-slider-polish.md`).

The web app reads `data/processed/` through a Vite plugin: served at `/data/` in dev
and copied into `dist/data/` on build, so the committed processed data is all that
is needed for a clean checkout.

Prep rebuild commands require the raw inputs (`data/ingested_data/parquet`,
`data/ingest_config/`, `data/timeline/`), which are not committed:

```sh
uv run --project apps/prep prep inspect                                          # dry-run canonical book report
uv run --project apps/prep prep sample --game man-city-vs-hull --outcome home    # dry-run sampled seconds
uv run --project apps/prep prep build                                            # regenerate data/processed/
```
