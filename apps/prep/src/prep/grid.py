"""1-second grid: bucketing, windowing and forward fill."""

from __future__ import annotations

from dataclasses import dataclass

import polars as pl

from .constants import BUCKET_MS, WINDOW_POST_MIN, WINDOW_PRE_MIN


@dataclass(frozen=True)
class Window:
    start_sec: int
    end_sec: int

    @property
    def n_seconds(self) -> int:
        return self.end_sec - self.start_sec + 1

    def t_of(self, ts_ms: int) -> int:
        return ts_ms // BUCKET_MS - self.start_sec


def compute_window(
    kickoff_ms: int,
    fulltime_ms: int,
    first_ts_ms: int,
    last_ts_ms: int,
) -> Window:
    """Target [kickoff-30m, FT+30m] intersected with the book data span."""
    target_start = kickoff_ms - WINDOW_PRE_MIN * 60_000
    target_end = fulltime_ms + WINDOW_POST_MIN * 60_000
    start = max(target_start, first_ts_ms)
    end = min(target_end, last_ts_ms)
    if end < start:
        raise ValueError("book data does not overlap the match window")
    return Window(start_sec=start // BUCKET_MS, end_sec=end // BUCKET_MS)


def bucket(frame: pl.DataFrame) -> pl.DataFrame:
    """Keep the last snapshot per (venue, second).

    Only a lean projection is sorted; the depth rows are then filtered by row
    number so the nested book columns are never sorted.
    """
    keys = frame.select("venue", "sec", "t_ms", "ts_recv_ms", "row_nr")
    keep = (
        keys.sort(["t_ms", "ts_recv_ms", "row_nr"])
        .unique(subset=["venue", "sec"], keep="last")
        .get_column("row_nr")
    )
    return frame.filter(pl.col("row_nr").is_in(keep.implode())).sort(["venue", "sec"])


def fill_grid(frame: pl.DataFrame, window: Window, columns: list[str]) -> pl.DataFrame:
    """Forward-fill ``columns`` onto the full 1 s grid, per venue.

    Seconds before a venue's first snapshot stay null.  The grid is built for
    every venue present in ``frame``.
    """
    grid = pl.DataFrame({"sec": range(window.start_sec, window.end_sec + 1)})
    parts = []
    for venue in frame["venue"].unique(maintain_order=True).to_list():
        source = (
            frame.filter(pl.col("venue") == venue)
            .sort("sec")
            .with_row_index("src_id")
        )
        filled = (
            grid.join(source.select("sec", "src_id"), on="sec", how="left")
            .with_columns(pl.col("src_id").forward_fill())
            .join(source.select("src_id", *columns), on="src_id", how="left")
            .with_columns(
                pl.lit(venue).alias("venue"),
                (pl.col("sec") - window.start_sec).cast(pl.Int32).alias("t"),
            )
            .drop("src_id")
            .select("t", "venue", *columns)
        )
        parts.append(filled)
    if not parts:
        return pl.DataFrame()
    return pl.concat(parts)
