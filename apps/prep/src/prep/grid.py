"""1-second grid, bucket/forward-fill and per-venue metric frame."""

from __future__ import annotations

import math
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path

import polars as pl

from .config import GameConfig
from .constants import (
    AGGREGATE_VENUE,
    BUCKET_MS,
    SLIPPAGE_SIZES_USD,
    VENUES,
    WINDOW_POST_MIN,
    WINDOW_PRE_MIN,
)
from .heatmap_bins import snapshot_heatmap_bins
from .metrics import BookState, compute_snapshot_metrics, last_update_ages, split_levels
from .timeline import MatchPhases, load_match_phases

METRIC_COLUMNS: tuple[str, ...] = (
    "mid_c",
    "best_bid_c",
    "best_ask_c",
    "touch_spread_c",
    "spread_10_c",
    *(f"buy_slip_{size}_c" for size in SLIPPAGE_SIZES_USD),
    *(f"sell_slip_{size}_c" for size in SLIPPAGE_SIZES_USD),
    *(f"buy_slip_from_mid_{size}_c" for size in SLIPPAGE_SIZES_USD),
    *(f"sell_slip_from_mid_{size}_c" for size in SLIPPAGE_SIZES_USD),
    "liq_5c_usd",
)

LEVEL_COUNT_COLUMNS: tuple[str, ...] = (
    "n_bid_levels",
    "n_ask_levels",
)

SCALAR_COLUMNS: tuple[str, ...] = METRIC_COLUMNS + LEVEL_COUNT_COLUMNS

# Per-grid-row sequence value, not a snapshot metric: filled by add_last_update_age_s.
AGE_COLUMNS: tuple[str, ...] = ("last_update_age_s",)

# Per-snapshot heatmap bins (spec 008): computed where metrics are and
# forward-filled unchanged, like the depth lists.
HEATMAP_BIN_COLUMNS: tuple[str, ...] = (
    "heat_bins_bid_usd",
    "heat_bins_ask_usd",
)

GRID_SCHEMA: dict[str, pl.DataType] = {
    "t": pl.Int32,
    "venue": pl.String,
    **{column: pl.Float32 for column in METRIC_COLUMNS},
    **{column: pl.Int32 for column in LEVEL_COUNT_COLUMNS},
    **{column: pl.Int32 for column in AGE_COLUMNS},
    "bid_px_micros": pl.List(pl.Int64),
    "bid_sz_micros": pl.List(pl.Int64),
    "ask_px_micros": pl.List(pl.Int64),
    "ask_sz_micros": pl.List(pl.Int64),
    **{column: pl.List(pl.Float32) for column in HEATMAP_BIN_COLUMNS},
}

DEPTH_COLUMNS: tuple[str, ...] = (
    "bid_px_micros",
    "bid_sz_micros",
    "ask_px_micros",
    "ask_sz_micros",
)


@dataclass(frozen=True)
class Window:
    target_start_ms: int
    target_end_ms: int
    first_book_ms: int
    last_book_ms: int
    start_sec: int
    end_sec: int
    phases: MatchPhases

    @property
    def n_seconds(self) -> int:
        return self.end_sec - self.start_sec + 1

    @property
    def start_ms(self) -> int:
        return self.start_sec * 1000

    @property
    def end_ms(self) -> int:
        return (self.end_sec + 1) * 1000 - 1

    def sec_to_iso(self, t: int) -> str:
        epoch = self.start_sec + t
        dt = datetime.fromtimestamp(epoch, tz=timezone.utc)
        return dt.strftime("%Y-%m-%dT%H:%M:%SZ")


def timestamp_ms_column() -> pl.Expr:
    """t = ts_exchange_ms if > 0 else ts_recv_ms."""

    return (
        pl.when(pl.col("ts_exchange_ms") > 0)
        .then(pl.col("ts_exchange_ms"))
        .otherwise(pl.col("ts_recv_ms"))
        .alias("_t_ms")
    )


def compute_window(
    canonical_game: pl.DataFrame,
    phases: MatchPhases,
    *,
    pre_min: int = WINDOW_PRE_MIN,
    post_min: int = WINDOW_POST_MIN,
) -> Window:
    """Window = [kickoff - pre, fulltime + post] intersected with book coverage.

    Whole seconds, inclusive of both end buckets; grid t = 0 .. n_seconds-1.
    """

    if canonical_game.height == 0:
        raise ValueError("cannot compute window: no canonical rows")

    times = canonical_game.select(timestamp_ms_column())["_t_ms"]
    first_book_ms = int(times.min())
    last_book_ms = int(times.max())
    target_start_ms = phases.kickoff_ms - pre_min * 60_000
    target_end_ms = phases.fulltime_ms + post_min * 60_000

    start_ms = max(target_start_ms, first_book_ms)
    end_ms = min(target_end_ms, last_book_ms)
    if end_ms < start_ms:
        raise ValueError("empty window: target window does not overlap book coverage")

    start_sec = math.floor(start_ms / BUCKET_MS)
    end_sec = math.floor(end_ms / BUCKET_MS)
    return Window(
        target_start_ms=target_start_ms,
        target_end_ms=target_end_ms,
        first_book_ms=first_book_ms,
        last_book_ms=last_book_ms,
        start_sec=start_sec,
        end_sec=end_sec,
        phases=phases,
    )


def configured_venues(game: GameConfig, outcome: str) -> list[str]:
    present = {mapping.venue for mapping in game.mappings if mapping.outcome == outcome}
    return [venue for venue in VENUES if venue in present]


def _bucket_snapshots(
    canonical: pl.DataFrame,
    *,
    game_slug: str,
    outcome: str,
    venue: str,
    window: Window,
) -> dict[
    int,
    tuple[
        dict[str, float | int | None],
        dict[str, list[int] | None],
        dict[str, list[float]],
    ],
]:
    """Keep the last row per (venue, sec) in-window, already forward-fill ready."""

    subset = canonical.filter(
        (pl.col("game") == game_slug)
        & (pl.col("outcome") == outcome)
        & (pl.col("venue") == venue)
    )
    if subset.height == 0:
        return {}

    work = (
        subset.with_row_index("_arrival")
        .with_columns(timestamp_ms_column())
        .with_columns((pl.col("_t_ms") // BUCKET_MS).alias("_sec"))
        .filter(pl.col("_sec").is_between(window.start_sec, window.end_sec))
        .sort(["_sec", "_t_ms", "ts_recv_ms", "_arrival"])
        .unique(subset=["_sec"], keep="last")
    )

    snapshots: dict[
        int,
        tuple[
            dict[str, float | int | None],
            dict[str, list[int] | None],
            dict[str, list[float]],
        ],
    ] = {}
    for row in work.iter_rows(named=True):
        bid_px, bid_sz = split_levels(row["bids"])
        ask_px, ask_sz = split_levels(row["asks"])
        bid_levels = list(zip(bid_px, bid_sz))
        ask_levels = list(zip(ask_px, ask_sz))
        metrics = compute_snapshot_metrics(bid_levels, ask_levels)
        depth: dict[str, list[int] | None] = {
            "bid_px_micros": bid_px,
            "bid_sz_micros": bid_sz,
            "ask_px_micros": ask_px,
            "ask_sz_micros": ask_sz,
        }
        bid_bins, ask_bins = snapshot_heatmap_bins(bid_levels, ask_levels)
        heat_bins: dict[str, list[float]] = {
            "heat_bins_bid_usd": bid_bins,
            "heat_bins_ask_usd": ask_bins,
        }
        snapshots[int(row["_sec"])] = (metrics, depth, heat_bins)
    return snapshots


def _merge_levels(
    books: list[tuple[list[int], list[int]]],
    *,
    descending: bool,
) -> tuple[list[int], list[int]]:
    """Merge same-price levels across venues, summing their sizes."""

    totals: dict[int, int] = {}
    for prices, sizes in books:
        for price, size in zip(prices, sizes):
            totals[price] = totals.get(price, 0) + size
    prices = sorted(totals, reverse=descending)
    return prices, [totals[price] for price in prices]


def _book_state(row: dict) -> BookState | None:
    """Book state for one grid row; None when the row has no book (both sides null)."""

    if row["bid_px_micros"] is None and row["ask_px_micros"] is None:
        return None
    return (
        row["best_bid_c"],
        row["best_ask_c"],
        row["bid_px_micros"],
        row["bid_sz_micros"],
        row["ask_px_micros"],
        row["ask_sz_micros"],
    )


def add_last_update_age_s(frame: pl.DataFrame) -> pl.DataFrame:
    """Fill `last_update_age_s` per venue in t order (see `last_update_ages`);
    a no-book row is null and resets that venue's run."""

    if frame.height == 0:
        return frame

    row_list = frame.rows(named=True)
    ages: list[int | None] = [None] * frame.height
    indices_by_venue: dict[object, list[int]] = {}
    for index, row in enumerate(row_list):
        indices_by_venue.setdefault(row["venue"], []).append(index)

    for indices in indices_by_venue.values():
        indices.sort(key=lambda i: row_list[i]["t"])
        states = [_book_state(row_list[i]) for i in indices]
        for index, age in zip(indices, last_update_ages(states), strict=True):
            ages[index] = age

    return frame.with_columns(pl.Series("last_update_age_s", ages, dtype=pl.Int32))


def build_aggregate_rows(venue_grid: pl.DataFrame) -> pl.DataFrame:
    """Build the aggregate pseudo-venue rows from a forward-filled venue grid.

    Per second, explode every venue with data, group by (side, price_micros),
    sum sizes, then compute the same snapshot metrics as an individual venue.
    """

    if venue_grid.height == 0:
        return pl.DataFrame(schema=GRID_SCHEMA)

    n_seconds = int(venue_grid["t"].max()) + 1
    by_t: dict[int, list[dict]] = {t: [] for t in range(n_seconds)}
    for row in venue_grid.iter_rows(named=True):
        if row["venue"] == AGGREGATE_VENUE:
            continue
        by_t[int(row["t"])].append(row)

    columns: dict[str, list] = {name: [] for name in GRID_SCHEMA}
    for t in range(n_seconds):
        rows = [
            row
            for row in by_t[t]
            if row["bid_px_micros"] is not None or row["ask_px_micros"] is not None
        ]
        columns["t"].append(t)
        columns["venue"].append(AGGREGATE_VENUE)
        if not rows:
            for metric in SCALAR_COLUMNS:
                columns[metric].append(None)
            for age_col in AGE_COLUMNS:
                columns[age_col].append(None)
            for depth_col in DEPTH_COLUMNS:
                columns[depth_col].append(None)
            for heat_col in HEATMAP_BIN_COLUMNS:
                columns[heat_col].append(None)
            continue

        bid_px, bid_sz = _merge_levels(
            [
                (row["bid_px_micros"] or [], row["bid_sz_micros"] or [])
                for row in rows
            ],
            descending=True,
        )
        ask_px, ask_sz = _merge_levels(
            [
                (row["ask_px_micros"] or [], row["ask_sz_micros"] or [])
                for row in rows
            ],
            descending=False,
        )
        bid_levels = list(zip(bid_px, bid_sz))
        ask_levels = list(zip(ask_px, ask_sz))
        metrics = compute_snapshot_metrics(bid_levels, ask_levels)
        for metric in SCALAR_COLUMNS:
            columns[metric].append(metrics[metric])
        for age_col in AGE_COLUMNS:
            columns[age_col].append(None)
        columns["bid_px_micros"].append(bid_px)
        columns["bid_sz_micros"].append(bid_sz)
        columns["ask_px_micros"].append(ask_px)
        columns["ask_sz_micros"].append(ask_sz)
        bid_bins, ask_bins = snapshot_heatmap_bins(bid_levels, ask_levels)
        columns["heat_bins_bid_usd"].append(bid_bins)
        columns["heat_bins_ask_usd"].append(ask_bins)

    return add_last_update_age_s(pl.DataFrame(columns, schema=GRID_SCHEMA))


def build_outcome_grid(
    canonical: pl.DataFrame,
    games: list[GameConfig],
    game_slug: str,
    outcome: str,
    window: Window,
) -> pl.DataFrame:
    """Forward-fill every configured venue over the 1 s grid and compute metrics.

    The aggregate pseudo-venue `all` is appended last.
    """

    game = next((g for g in games if g.slug == game_slug), None)
    if game is None:
        raise ValueError(f"unknown game slug: {game_slug}")

    venues = configured_venues(game, outcome)
    if not venues:
        raise ValueError(f"{game_slug}/{outcome}: no configured venues")

    columns: dict[str, list] = {name: [] for name in GRID_SCHEMA}

    for venue in venues:
        snapshots = _bucket_snapshots(
            canonical,
            game_slug=game_slug,
            outcome=outcome,
            venue=venue,
            window=window,
        )
        current: (
            tuple[
                dict[str, float | int | None],
                dict[str, list[int] | None],
                dict[str, list[float]],
            ]
            | None
        ) = None
        for t in range(window.n_seconds):
            sec = window.start_sec + t
            snapshot = snapshots.get(sec)
            if snapshot is not None:
                current = snapshot

            columns["t"].append(t)
            columns["venue"].append(venue)
            if current is None:
                for metric in SCALAR_COLUMNS:
                    columns[metric].append(None)
                for age_col in AGE_COLUMNS:
                    columns[age_col].append(None)
                for depth_col in DEPTH_COLUMNS:
                    columns[depth_col].append(None)
                for heat_col in HEATMAP_BIN_COLUMNS:
                    columns[heat_col].append(None)
            else:
                metrics, depth, heat_bins = current
                for metric in SCALAR_COLUMNS:
                    columns[metric].append(metrics[metric])
                for age_col in AGE_COLUMNS:
                    columns[age_col].append(None)
                for depth_col in DEPTH_COLUMNS:
                    columns[depth_col].append(depth[depth_col])
                for heat_col in HEATMAP_BIN_COLUMNS:
                    columns[heat_col].append(heat_bins[heat_col])

    venue_grid = add_last_update_age_s(pl.DataFrame(columns, schema=GRID_SCHEMA))
    return pl.concat(
        [venue_grid, build_aggregate_rows(venue_grid)], how="vertical_relaxed"
    )


def load_game_phases(game: GameConfig) -> MatchPhases:
    if game.timeline is None:
        raise ValueError(f"{game.slug}: timeline path is not configured")
    return load_match_phases(Path(game.timeline))
