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


def game_window(
    canonical: pl.DataFrame, game: GameConfig, kickoff_ms: int, fulltime_ms: int
) -> Window:
    sub = canonical.filter(pl.col("game") == game.slug)
    if sub.height == 0:
        raise ValueError(f"no book rows for game {game.slug}")
    return compute_window(
        kickoff_ms, fulltime_ms, int(sub["t_ms"].min()), int(sub["t_ms"].max())
    )


def build_game(
    game: GameConfig,
    parquet_dir: str,
    outcomes: tuple[str, ...] = OUTCOMES,
    venues: list[str] | None = None,
) -> tuple[Window, dict[str, pl.DataFrame]]:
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
                continue
            rows = bucket(depth)
            del depth
            metrics = metrics_frame(rows)
            rows = pl.concat([rows.select("sec", "venue"), metrics], how="horizontal")
            parts[outcome].append(fill_grid(rows, window, VALUE_COLUMNS))

    result = {
        outcome: pl.concat(frames).sort(["venue", "t"])
        for outcome, frames in parts.items()
        if frames
    }
    return window, result
