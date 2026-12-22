# pm-soccer-depth

Visualizing the Orderbook Depth of different Prediction Markets during Soccer Games

We will visualize how prediction markets orderbook liquidity changes as the game stats and different game state changes occur. 

We will analyze the following games: 

1. Brentford vs Newcastle - [PL](https://www.premierleague.com/en/match/2645347/brentford-vs-newcastle-united)
2. Manchester City vs Hull City - [PL](https://www.premierleague.com/en/match/2645352/manchester-city-vs-hull-city)
3. Liverpool vs Totenham - [PL](https://www.premierleague.com/en/match/2645351/liverpool-vs-tottenham-hotspur)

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
- `data/` – raw inputs (git-ignored) and the committed `data/processed/` output.
- `spec/` – specs; the current one is `spec/001-soccer-depth-visualizer.md`.
- `docs/` – schema references (`docs/parquet.md`).

## Commands

Prep, from the repository root:

```sh
uv sync --project apps/prep
uv run --project apps/prep pytest
uv run --project apps/prep prep inspect   # dry-run canonical book report
uv run --project apps/prep prep build     # writes data/processed/
```

Web:

```sh
cd apps/web
bun install
bun run dev        # http://localhost:5173
bun run build      # type-check + static build into dist/
bun run typecheck
```

The web app reads the committed prep output through a Vite plugin: served at
`/data/processed` in dev and copied into `dist/data/processed` on build.
