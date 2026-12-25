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
  `spec/004-comparison-game-selector.md` (rail game selector and deep links),
  `spec/005-unified-timeline-slider.md` (shared persistent timeline slider),
  `spec/006-compare-slider-polish.md` (compare slider polish) and
  `spec/007-ui-consistency.md` (shared top bar, URL state, one colour meaning,
  shared time axis and crosshair, mobile drawer; see
  `docs/adr/0007-ui-consistency.md`).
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
porting `claude.html` onto the processed parquet data). Both routes share one sticky top
bar (`apps/web/src/shared/TopBar.vue`): page switch, game dropdown, outcome segmented
control with current mids, play/pause, speed, match clock and the shared timeline slider
(`apps/web/src/shared/TimelineSlider.vue`, phase bands, event markers, score stretches and
a seconds clock bubble), plus section jump links (Depth/Metrics/Table on `/`,
Books/Heatmaps/Metrics on `/compare`). `/compare` page tools (event zoom, full match, match
window and export) sit in a non-sticky tools section below the bar. At 900px and below only
play, clock and timeline stay sticky and the rail (venues, match details, events) opens as a
native `dialog` drawer from the `Venues and events` button.

Query params (both routes, see `spec/007-ui-consistency.md` T1): `game` (for example
`man-city-vs-hull` or `liverpool-vs-tottenham`), `outcome` (`home`/`draw`/`away`) and `t`
(whole second; written on pause, seek end and page navigation, never per playback frame).
Invalid values fall back to route defaults; the default `t` is kick-off. Example:
`/?game=liverpool-vs-tottenham&outcome=away&t=4000` — following the Compare link keeps the
same game, outcome and time. Other params are preserved.

Shortcut: Space toggles playback on both routes (ignored in text fields, selects and
buttons, and on key repeat). The timeline slider keeps its native range keyboard control,
and hovering any time chart shows a shared crosshair; clicking a chart seeks and pauses.

Both routes share one uniform theme (light/dark following `prefers-color-scheme`, Archivo
Variable for words, JetBrains Mono Variable for numbers) with one colour meaning: teal and
red are bid and ask only, phases and scores are neutral greys, and each venue keeps one
colour on both routes (see `spec/003-uniform-theme.md`, `spec/004-comparison-game-selector.md`,
`spec/005-unified-timeline-slider.md`, `spec/006-compare-slider-polish.md` and their ADRs
under `docs/adr/`). Video export on `/compare` downloads as `<game-slug>.mp4`.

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
