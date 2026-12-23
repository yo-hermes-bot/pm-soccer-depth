"""Load raw book parquet and canonicalize each venue's Yes book."""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
from typing import Sequence

import polars as pl

from .config import GameConfig, InstrumentSpec
from .constants import MICROS, PAIR_MID_TOLERANCE_MICROS, VIRTUAL_PAIR_VENUES

INSPECT_COLUMNS: tuple[str, ...] = (
    "ts_exchange_ms",
    "ts_recv_ms",
    "venue",
    "instrument",
    "seq",
    "best_bid_micros",
    "best_ask_micros",
)

FULL_BOOK_COLUMNS: tuple[str, ...] = (*INSPECT_COLUMNS, "bids", "asks")


@dataclass
class PairValidation:
    venue: str
    raw_rows: int = 0
    pairs: int = 0
    unpaired: int = 0
    seq_mismatches: int = 0
    ts_mismatches: int = 0
    mid_sum_anomalies: int = 0
    mid_uncheckable: int = 0
    max_mid_sum_error_micros: float | None = None

    def merge(self, other: "PairValidation") -> None:
        self.raw_rows += other.raw_rows
        self.pairs += other.pairs
        self.unpaired += other.unpaired
        self.seq_mismatches += other.seq_mismatches
        self.ts_mismatches += other.ts_mismatches
        self.mid_sum_anomalies += other.mid_sum_anomalies
        self.mid_uncheckable += other.mid_uncheckable
        if other.max_mid_sum_error_micros is not None:
            if self.max_mid_sum_error_micros is None:
                self.max_mid_sum_error_micros = other.max_mid_sum_error_micros
            else:
                self.max_mid_sum_error_micros = max(
                    self.max_mid_sum_error_micros, other.max_mid_sum_error_micros
                )


@dataclass
class DirectValidation:
    venue: str
    expected_pairs: int = 0
    complete_pairs: int = 0
    missing_instruments: int = 0
    count_mismatches: int = 0

    def merge(self, other: "DirectValidation") -> None:
        self.expected_pairs += other.expected_pairs
        self.complete_pairs += other.complete_pairs
        self.missing_instruments += other.missing_instruments
        self.count_mismatches += other.count_mismatches


@dataclass
class CanonicalData:
    canonical: pl.DataFrame
    pair_validations: dict[str, PairValidation]
    direct_validations: dict[str, DirectValidation]
    warnings: list[str]


def load_book_frame(
    parquet_dir: Path | str,
    games: Sequence[GameConfig],
    columns: Sequence[str] | None = None,
) -> tuple[pl.DataFrame, int]:
    """Read book_*.parquet rows for the selected games, preserving arrival order.

    Returns (frame, number_of_files). Row order across sorted files and within
    each file is the arrival order needed for Yes/No pair canonicalization.
    """

    directory = Path(parquet_dir)
    files = sorted(directory.glob("book_*.parquet"))
    if not files:
        raise FileNotFoundError(f"no book_*.parquet files in {directory}")

    venues: set[str] = set()
    instruments: set[str] = set()
    for game in games:
        for mapping in game.mappings:
            venues.add(mapping.venue)
            instruments.add(mapping.instrument)
            instruments.add(mapping.no_instrument)
    if not instruments:
        raise ValueError("no instruments found in selected games")

    selected_columns = list(columns or INSPECT_COLUMNS)
    frame = (
        pl.scan_parquet([str(path) for path in files])
        .select(selected_columns)
        .filter(
            pl.col("venue").is_in(sorted(venues))
            & pl.col("instrument").is_in(sorted(instruments))
        )
        .collect()
    )
    return frame, len(files)


def _empty_canonical(columns: Sequence[str]) -> pl.DataFrame:
    schema: dict[str, pl.DataType] = {column: pl.Null for column in columns}
    schema["game"] = pl.String
    schema["outcome"] = pl.String
    return pl.DataFrame(schema=schema)


def _pair_stats(
    yes_part: pl.DataFrame,
    no_part: pl.DataFrame,
    tolerance_micros: int,
) -> tuple[int, int, int, int, int, float | None]:
    """Compare aligned Yes/No rows and return mismatch counters."""

    count = yes_part.height
    if count == 0:
        return 0, 0, 0, 0, 0, None

    seq_mismatches = int((yes_part["seq"] != no_part["seq"]).sum())
    ts_mismatches = int((yes_part["ts_exchange_ms"] != no_part["ts_exchange_ms"]).sum())

    bid_yes = yes_part["best_bid_micros"]
    ask_yes = yes_part["best_ask_micros"]
    bid_no = no_part["best_bid_micros"]
    ask_no = no_part["best_ask_micros"]

    valid = bid_yes.is_not_null() & ask_yes.is_not_null() & bid_no.is_not_null() & ask_no.is_not_null()
    mid_uncheckable = int((~valid).sum())
    if int(valid.sum()) == 0:
        return seq_mismatches, ts_mismatches, 0, mid_uncheckable, 0, None

    # Pair mid sum: ((bid_yes + ask_yes) / 2 + (bid_no + ask_no) / 2) in micros.
    mid_sum = (bid_yes + ask_yes + bid_no + ask_no).cast(pl.Float64) / 2.0
    error = (mid_sum - float(MICROS)).abs()
    valid_error = error.filter(valid)
    anomalies = int((valid_error > tolerance_micros).sum())
    max_error = float(valid_error.max()) if valid_error.len() > 0 else None
    return seq_mismatches, ts_mismatches, anomalies, mid_uncheckable, int(valid.sum()), max_error


def canonicalize_books(
    frame: pl.DataFrame,
    games: Sequence[GameConfig],
    *,
    tolerance_micros: int = PAIR_MID_TOLERANCE_MICROS,
) -> CanonicalData:
    """Canonicalize input books to the Yes book for every configured outcome.

    - hyperliquid: Yes coin is #<id>0 (direct row selection).
    - polymarket: even token in each configured Yes/No pair (direct row selection).
    - all other venues: rows arrive in consecutive Yes/No pairs per instrument;
      the first row in arrival order is Yes. Pairs are validated (shared seq and
      exchange timestamp, mid sums ~= 1.0).
    """

    required = {"ts_exchange_ms", "ts_recv_ms", "venue", "instrument", "seq"}
    missing = required.difference(frame.columns)
    if missing:
        raise ValueError(f"book frame is missing required columns: {sorted(missing)}")

    source_columns = list(frame.columns)
    work = frame.with_row_index("_ord") if "_ord" not in frame.columns else frame
    if "_ord" not in frame.columns:
        work = work.sort("_ord")

    # Flatten specs with their game slug.
    specs: list[tuple[str, InstrumentSpec]] = [
        (game.slug, mapping) for game in games for mapping in game.mappings
    ]

    canonical_parts: list[pl.DataFrame] = []
    pair_validations: dict[str, PairValidation] = {}
    direct_validations: dict[str, DirectValidation] = {}
    warnings: list[str] = []

    for game_slug, mapping in specs:
        if mapping.venue in VIRTUAL_PAIR_VENUES:
            part = work.filter(
                (pl.col("venue") == mapping.venue)
                & (pl.col("instrument") == mapping.instrument)
            ).sort("_ord")

            raw_rows = part.height
            if raw_rows == 0:
                warnings.append(
                    f"{game_slug}/{mapping.outcome}/{mapping.venue}: no rows for instrument "
                    f"{mapping.instrument}"
                )
                validation = PairValidation(venue=mapping.venue)
            else:
                yes_all = part.gather_every(2, offset=0)
                no_all = part.gather_every(2, offset=1)
                pair_count = min(yes_all.height, no_all.height)
                yes = yes_all.head(pair_count)
                no = no_all.head(pair_count)
                unpaired = raw_rows - 2 * pair_count

                seq_mismatch, ts_mismatch, mid_anomalies, mid_uncheckable, _, max_err = _pair_stats(
                    yes, no, tolerance_micros
                )
                validation = PairValidation(
                    venue=mapping.venue,
                    raw_rows=raw_rows,
                    pairs=pair_count,
                    unpaired=unpaired,
                    seq_mismatches=seq_mismatch,
                    ts_mismatches=ts_mismatch,
                    mid_sum_anomalies=mid_anomalies,
                    mid_uncheckable=mid_uncheckable,
                    max_mid_sum_error_micros=max_err,
                )
                if unpaired or seq_mismatch or ts_mismatch or mid_anomalies:
                    warnings.append(
                        f"{game_slug}/{mapping.outcome}/{mapping.venue} ({mapping.instrument}): "
                        f"pair validation unpaired={unpaired} seq_mismatch={seq_mismatch} "
                        f"ts_mismatch={ts_mismatch} mid_sum_anomalies={mid_anomalies}"
                    )

                canonical = yes.with_columns(
                    pl.lit(game_slug).alias("game"),
                    pl.lit(mapping.outcome).alias("outcome"),
                ).select(["game", "outcome", *source_columns])
                canonical_parts.append(canonical)

            existing = pair_validations.setdefault(mapping.venue, PairValidation(venue=mapping.venue))
            existing.merge(validation)
        else:
            yes_part = work.filter(
                (pl.col("venue") == mapping.venue)
                & (pl.col("instrument") == mapping.instrument)
            )
            no_part = work.filter(
                (pl.col("venue") == mapping.venue)
                & (pl.col("instrument") == mapping.no_instrument)
            )
            yes_rows = yes_part.height
            no_rows = no_part.height

            validation = DirectValidation(
                venue=mapping.venue,
                expected_pairs=1,
                complete_pairs=1 if yes_rows > 0 and no_rows > 0 else 0,
                missing_instruments=(1 if yes_rows == 0 else 0) + (1 if no_rows == 0 else 0),
                count_mismatches=1 if yes_rows != no_rows else 0,
            )
            existing = direct_validations.setdefault(
                mapping.venue, DirectValidation(venue=mapping.venue)
            )
            existing.merge(validation)

            if yes_rows == 0:
                warnings.append(
                    f"{game_slug}/{mapping.outcome}/{mapping.venue}: no rows for instrument "
                    f"{mapping.instrument}"
                )
            elif no_rows == 0:
                warnings.append(
                    f"{game_slug}/{mapping.outcome}/{mapping.venue}: missing paired No row "
                    f"instrument {mapping.no_instrument}"
                )
            elif yes_rows != no_rows:
                warnings.append(
                    f"{game_slug}/{mapping.outcome}/{mapping.venue}: yes/no row count mismatch "
                    f"(yes={yes_rows} no={no_rows})"
                )

            canonical = yes_part.with_columns(
                pl.lit(game_slug).alias("game"),
                pl.lit(mapping.outcome).alias("outcome"),
            ).select(["game", "outcome", *source_columns])
            canonical_parts.append(canonical)

    if canonical_parts:
        canonical_frame = pl.concat(canonical_parts, how="vertical_relaxed")
    else:
        canonical_frame = _empty_canonical(source_columns)

    return CanonicalData(
        canonical=canonical_frame,
        pair_validations=pair_validations,
        direct_validations=direct_validations,
        warnings=warnings,
    )
