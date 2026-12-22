"""Raw parquet loading and Yes-book canonicalization.

Raw rows carry no Yes/No outcome column.  We keep only the Yes book:

- single-rule venues (hyperliquid, polymarket): the Yes instrument is known
  from the ingest config, so only those rows are read;
- pair-rule venues (the rest): Yes and No snapshots share
  ``(venue, instrument, seq)`` and arrive as consecutive rows, Yes first.  Rows
  are ordered by their original file position and paired inside each
  ``(venue, instrument, seq)`` group; the No row is discarded.
"""

from __future__ import annotations

import glob
from dataclasses import dataclass
from pathlib import Path

import polars as pl

from .config import YES_PAIR, GameConfig, GamesConfig
from .constants import BUCKET_MS, MICROS, PAIR_MID_TOLERANCE_MICROS

BASE_COLUMNS = (
    "row_nr",
    "ts_exchange_ms",
    "ts_recv_ms",
    "venue",
    "instrument",
    "seq",
    "best_bid_micros",
    "best_ask_micros",
)
DEPTH_COLUMNS = ("bids", "asks")


@dataclass
class CanonicalData:
    """Canonical Yes-book rows plus a per-(game, outcome, venue) audit."""

    frame: pl.DataFrame
    audit: pl.DataFrame


def parquet_files(parquet_dir: str | Path) -> list[str]:
    files = sorted(glob.glob(str(Path(parquet_dir) / "book_*.parquet")))
    if not files:
        raise FileNotFoundError(f"no book_*.parquet files under {parquet_dir}")
    return files


def _spec_frame(games: GamesConfig) -> pl.DataFrame:
    rows = []
    for game in games.games:
        for spec in game.specs:
            rows.append(
                {
                    "instrument": spec.instrument,
                    "game": game.slug,
                    "outcome": spec.outcome,
                    "venue": spec.venue,
                    "yes_rule": spec.yes_rule,
                }
            )
    return pl.DataFrame(rows)


def load_raw(
    games: GamesConfig,
    parquet_dir: str | Path,
    with_depth: bool = False,
    game_slug: str | None = None,
    venue: str | None = None,
) -> pl.DataFrame:
    """Read only the rows of instruments belonging to the configured games."""
    specs = _spec_frame(games)
    if game_slug is not None:
        specs = specs.filter(pl.col("game") == game_slug)
    if venue is not None:
        specs = specs.filter(pl.col("venue") == venue)
    instruments = specs["instrument"].unique().to_list()
    columns = list(BASE_COLUMNS) + (list(DEPTH_COLUMNS) if with_depth else [])
    raw = (
        pl.scan_parquet(parquet_files(parquet_dir))
        .with_row_index("row_nr")
        .filter(pl.col("instrument").is_in(instruments))
        .select(columns)
        .collect()
    )
    return raw.join(specs, on="instrument", how="inner")


def canonicalize(raw: pl.DataFrame) -> CanonicalData:
    """Reduce raw rows to the Yes book and compute the pairing audit."""
    df = raw.sort("row_nr").with_columns(
        pl.when(pl.col("ts_exchange_ms") > 0)
        .then(pl.col("ts_exchange_ms"))
        .otherwise(pl.col("ts_recv_ms"))
        .alias("t_ms"),
        (pl.col("ts_exchange_ms") == 0).alias("ts_fallback"),
    )
    df = df.with_columns(
        pl.int_range(pl.len()).over(["venue", "instrument", "seq"]).alias("pair_pos"),
        (pl.col("t_ms") // BUCKET_MS).alias("sec"),
    )

    # Pair audit (pair-rule venues only): group size and the two mids of
    # every Yes/No pair.  Single-rule venues already are the Yes book.
    pair_rows = df.filter(pl.col("yes_rule") == YES_PAIR)
    grouped = (
        pair_rows.group_by(["game", "outcome", "venue", "instrument", "seq"])
        .agg(
            pl.len().alias("n"),
            ((pl.col("best_bid_micros") + pl.col("best_ask_micros")) / 2)
            .sort_by("pair_pos")
            .first()
            .alias("mid_first"),
            ((pl.col("best_bid_micros") + pl.col("best_ask_micros")) / 2)
            .sort_by("pair_pos")
            .last()
            .alias("mid_last"),
        )
        .with_columns(
            (pl.col("n") // 2).alias("n_pairs"),
            (pl.col("n") % 2).alias("n_unpaired"),
            (pl.col("mid_first") + pl.col("mid_last")).alias("pair_mid_sum"),
        )
    )
    audit = (
        grouped.group_by(["game", "outcome", "venue"])
        .agg(
            pl.col("n").sum().alias("raw_rows"),
            pl.col("n_pairs").sum().alias("pairs"),
            pl.col("n_unpaired").sum().alias("unpaired"),
            (
                (pl.col("n_pairs") >= 1)
                & (pl.col("pair_mid_sum").is_not_null())
                & (
                    (pl.col("pair_mid_sum") - MICROS).abs()
                    > PAIR_MID_TOLERANCE_MICROS
                )
            )
            .sum()
            .alias("pair_mid_bad"),
            pl.col("pair_mid_sum").is_null().sum().alias("pair_mid_unknown"),
        )
        .sort(["game", "outcome", "venue"])
    )

    single = df.filter(pl.col("yes_rule") != YES_PAIR)
    paired = df.filter(pl.col("yes_rule") == YES_PAIR)
    yes = paired.filter(pl.col("pair_pos") % 2 == 0)
    frame = pl.concat([single, yes]).sort(
        ["game", "outcome", "venue", "t_ms", "ts_recv_ms", "row_nr"]
    )

    # Per-venue summary of the kept Yes rows.
    summary = (
        frame.group_by(["game", "outcome", "venue"])
        .agg(
            pl.len().alias("yes_rows"),
            pl.col("sec").n_unique().alias("active_seconds"),
            pl.col("t_ms").min().alias("first_t_ms"),
            pl.col("t_ms").max().alias("last_t_ms"),
            pl.col("ts_fallback").sum().alias("ts_fallback_rows"),
        )
        .sort(["game", "outcome", "venue"])
    )
    audit = audit.join(summary, on=["game", "outcome", "venue"], how="full", coalesce=True)
    return CanonicalData(frame=frame, audit=audit)


def load_depth(
    game: GameConfig,
    parquet_dir: str | Path,
    venue: str,
    outcome: str,
) -> pl.DataFrame:
    """Lean canonical Yes book for one (game, venue, outcome) with depth.

    Only the rows of this single instrument are read, so the memory peak stays
    at one book's raw snapshots.  Returns ``row_nr, t_ms, ts_recv_ms, sec,
    bids, asks`` (plus constant ``venue``/``outcome`` columns).
    """
    spec = next(
        (s for s in game.specs if s.venue == venue and s.outcome == outcome), None
    )
    if spec is None:
        return pl.DataFrame()
    raw = (
        pl.scan_parquet(parquet_files(parquet_dir))
        .with_row_index("row_nr")
        .filter(pl.col("instrument") == spec.instrument)
        .select(list(BASE_COLUMNS) + list(DEPTH_COLUMNS))
        .collect()
    )
    if raw.height == 0:
        return pl.DataFrame()
    if spec.yes_rule == YES_PAIR:
        # Yes/No rows share (instrument, seq) and arrive consecutively, Yes
        # first; arrival order is the parquet row order.
        keep = (
            pl.int_range(pl.len())
            .over(["venue", "instrument", "seq"])
            .alias("pair_pos")
        )
        raw = raw.with_columns(keep).filter(pl.col("pair_pos") % 2 == 0)
    raw = raw.with_columns(
        pl.when(pl.col("ts_exchange_ms") > 0)
        .then(pl.col("ts_exchange_ms"))
        .otherwise(pl.col("ts_recv_ms"))
        .alias("t_ms"),
    )
    return raw.select(
        "row_nr",
        "t_ms",
        "ts_recv_ms",
        (pl.col("t_ms") // BUCKET_MS).alias("sec"),
        "bids",
        "asks",
        pl.lit(venue).alias("venue"),
        pl.lit(outcome).alias("outcome"),
    )


def load_canonical(
    games: GamesConfig,
    parquet_dir: str | Path,
    with_depth: bool = False,
    game_slug: str | None = None,
    venue: str | None = None,
) -> CanonicalData:
    return canonicalize(
        load_raw(
            games,
            parquet_dir,
            with_depth=with_depth,
            game_slug=game_slug,
            venue=venue,
        )
    )
