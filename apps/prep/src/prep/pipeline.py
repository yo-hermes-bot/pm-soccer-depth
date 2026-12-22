"""Per-game/per-outcome assembly of the processed frames.

Venues are processed one at a time with depth columns: the raw nested books are
the memory peak, and the filled per-second frame is tiny by comparison.
"""

from __future__ import annotations

import polars as pl

from .canonical import load_canonical, load_depth
from .config import OUTCOMES, GameConfig, GamesConfig, VENUES
from .grid import Window, bucket, compute_window, fill_grid
from .metrics import DEPTH_OUT_COLUMNS, METRIC_COLUMNS, metrics_frame
from .timeline import load_timeline

VALUE_COLUMNS = list(METRIC_COLUMNS) + list(DEPTH_OUT_COLUMNS)


def aggregate(frame: pl.DataFrame) -> pl.DataFrame:
    """Merge every venue's book per second into the ``all`` pseudo-venue."""
    from .config import AGGREGATE
    from .metrics import book_metrics

    depth = frame.filter(pl.col("venue") != AGGREGATE)
    bids = (
        depth.select(
            "t",
            pl.col("bid_px_micros").alias("px"),
            pl.col("bid_sz_micros").alias("sz"),
        )
        .explode(["px", "sz"])
        .drop_nulls()
        .group_by(["t", "px"])
        .agg(pl.col("sz").sum())
        .sort(["t", "px"], descending=[False, True])
        .group_by("t", maintain_order=True)
        .agg(pl.col("px").alias("bpx"), pl.col("sz").alias("bsz"))
    )
    asks = (
        depth.select(
            "t",
            pl.col("ask_px_micros").alias("px"),
            pl.col("ask_sz_micros").alias("sz"),
        )
        .explode(["px", "sz"])
        .drop_nulls()
        .group_by(["t", "px"])
        .agg(pl.col("sz").sum())
        .sort(["t", "px"])
        .group_by("t", maintain_order=True)
        .agg(pl.col("px").alias("apx"), pl.col("sz").alias("asz"))
    )
    merged = bids.join(asks, on="t", how="full", coalesce=True).sort("t")

    records = []
    for row in merged.iter_rows(named=True):
        bid_levels = [
            {"price": p, "size": s}
            for p, s in zip(row["bpx"] or [], row["bsz"] or [])
        ]
        ask_levels = [
            {"price": p, "size": s}
            for p, s in zip(row["apx"] or [], row["asz"] or [])
        ]
        metrics = book_metrics(bid_levels, ask_levels)
        records.append(
            {
                "t": row["t"],
                "venue": AGGREGATE,
                **metrics,
                "bid_px_micros": [level["price"] for level in bid_levels],
                "bid_sz_micros": [level["size"] for level in bid_levels],
                "ask_px_micros": [level["price"] for level in ask_levels],
                "ask_sz_micros": [level["size"] for level in ask_levels],
            }
        )
    if not records:
        return pl.DataFrame()
    out = pl.DataFrame(records)
    # Every second gets an aggregate row; null before any venue has data.
    grid = pl.DataFrame({"t": frame["t"].unique().sort()})
    return (
        grid.join(out, on="t", how="left")
        .with_columns(pl.col("venue").fill_null(AGGREGATE))
        .select(["t", "venue", *VALUE_COLUMNS])
        .sort("t")
    )


def game_window(
    canonical: pl.DataFrame, game: GameConfig, kickoff_ms: int, fulltime_ms: int
) -> Window:
    sub = canonical.filter(pl.col("game") == game.slug)
    if sub.height == 0:
        raise ValueError(f"no book rows for game {game.slug}")
    return compute_window(
        kickoff_ms, fulltime_ms, int(sub["t_ms"].min()), int(sub["t_ms"].max())
    )


def null_frame(window: Window, venue: str) -> pl.DataFrame:
    """A full-grid row set with no book (venue configured but never seen)."""
    return pl.DataFrame(
        {
            "t": pl.int_range(0, window.n_seconds, eager=True, dtype=pl.Int32),
            "venue": pl.lit(venue, dtype=pl.String),
            **{c: pl.lit(None, dtype=pl.Float32).alias(c) for c in METRIC_COLUMNS},
            **{
                c: pl.lit(None, dtype=pl.List(pl.Int64)).alias(c)
                for c in DEPTH_OUT_COLUMNS
            },
        }
    )


def build_game(
    game: GameConfig,
    parquet_dir: str,
    outcomes: tuple[str, ...] = OUTCOMES,
    venues: list[str] | None = None,
) -> tuple[Window, dict[str, pl.DataFrame], pl.DataFrame]:
    """Build every requested outcome for one game, one venue at a time."""
    one_game = GamesConfig([game])
    timeline = load_timeline(game.timeline)
    flat = load_canonical(one_game, parquet_dir)
    window = game_window(
        flat.frame, game, timeline.kickoff_ms, timeline.fulltime_ms
    )
    present = set(flat.frame["venue"].unique().to_list())
    order = [
        venue
        for venue in VENUES
        if venue in present and (venues is None or venue in venues)
    ]

    parts: dict[str, list[pl.DataFrame]] = {outcome: [] for outcome in outcomes}
    for venue in order:
        for outcome in outcomes:
            depth = load_depth(game, parquet_dir, venue, outcome)
            if depth.height == 0:
                configured = any(
                    s.venue == venue and s.outcome == outcome for s in game.specs
                )
                if configured:
                    parts[outcome].append(null_frame(window, venue))
                continue
            rows = bucket(depth)
            del depth
            metrics = metrics_frame(rows)
            rows = pl.concat([rows.select("sec", "venue"), metrics], how="horizontal")
            parts[outcome].append(fill_grid(rows, window, VALUE_COLUMNS))

    result = {}
    for outcome, frames in parts.items():
        if not frames:
            continue
        frame = pl.concat(frames)
        all_frame = aggregate(frame)
        if all_frame.height:
            frame = pl.concat([frame, all_frame], how="vertical_relaxed")
        result[outcome] = frame.sort(["venue", "t"])
    return window, result, flat.audit
