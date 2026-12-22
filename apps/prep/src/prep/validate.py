"""Validation invariants for the processed frames."""

from __future__ import annotations

from dataclasses import dataclass, field

import polars as pl

from .config import AGGREGATE


@dataclass
class OutcomeValidation:
    outcome: str
    rows: int
    expected_rows: int
    crossed: int = 0
    agg_checked: int = 0
    agg_mismatches: int = 0
    problems: list[str] = field(default_factory=list)

    @property
    def ok(self) -> bool:
        return not self.problems

    def summary(self) -> str:
        state = "ok" if self.ok else "PROBLEMS"
        extra = (
            f"crossed={self.crossed} (kept), "
            f"aggregate sample={self.agg_checked} mismatches={self.agg_mismatches}"
        )
        problems = f" problems={self.problems}" if self.problems else ""
        return (
            f"{self.outcome}: {self.rows}/{self.expected_rows} rows [{state}] {extra}"
            f"{problems}"
        )


def _aggregate_mismatches(frame: pl.DataFrame, t: int) -> int:
    agg = frame.filter((pl.col("venue") == AGGREGATE) & (pl.col("t") == t))
    venues = frame.filter((pl.col("venue") != AGGREGATE) & (pl.col("t") == t))
    if agg.height == 0:
        return 1
    row = agg.row(0, named=True)
    sums = {"bid": {}, "ask": {}}
    for other in venues.iter_rows(named=True):
        for side, px, sz in (
            ("bid", "bid_px_micros", "bid_sz_micros"),
            ("ask", "ask_px_micros", "ask_sz_micros"),
        ):
            for price, size in zip(other[px] or [], other[sz] or []):
                sums[side][price] = sums[side].get(price, 0) + size
    got = {
        "bid": dict(zip(row["bid_px_micros"] or [], row["bid_sz_micros"] or [])),
        "ask": dict(zip(row["ask_px_micros"] or [], row["ask_sz_micros"] or [])),
    }
    return int(got["bid"] != sums["bid"]) + int(got["ask"] != sums["ask"])


def validate_outcome(
    outcome: str,
    frame: pl.DataFrame,
    n_seconds: int,
    n_venues: int,
    sample_step: int = 97,
) -> OutcomeValidation:
    report = OutcomeValidation(
        outcome=outcome, rows=frame.height, expected_rows=n_seconds * n_venues
    )
    if frame.height != report.expected_rows:
        report.problems.append("row count != n_seconds x n_venues")

    coverage = frame.group_by("venue").agg(
        pl.len().alias("rows"), pl.col("t").n_unique().alias("seconds")
    )
    if coverage.filter(pl.col("rows") != n_seconds).height:
        report.problems.append("a venue does not have one row per second")

    if frame.filter(
        pl.col("mid_c").is_not_null()
        & ((pl.col("mid_c") < 0) | (pl.col("mid_c") > 100))
    ).height:
        report.problems.append("mid_c outside [0, 100]")

    for column in (
        "bid_sz_micros",
        "ask_sz_micros",
    ):
        sizes = frame[column].explode().drop_nulls()
        if sizes.len() and sizes.min() < 0:
            report.problems.append(f"negative sizes in {column}")

    unsorted_bids = frame.filter(
        pl.col("bid_px_micros").is_not_null()
        & (
            pl.col("bid_px_micros")
            != pl.col("bid_px_micros").list.sort(descending=True)
        )
    )
    unsorted_asks = frame.filter(
        pl.col("ask_px_micros").is_not_null()
        & (pl.col("ask_px_micros") != pl.col("ask_px_micros").list.sort())
    )
    if unsorted_bids.height or unsorted_asks.height:
        report.problems.append("books not best-first sorted")

    report.crossed = frame.filter(
        pl.col("best_bid_c").is_not_null()
        & pl.col("best_ask_c").is_not_null()
        & (pl.col("best_bid_c") > pl.col("best_ask_c"))
    ).height

    for t in range(0, n_seconds, sample_step):
        report.agg_checked += 1
        report.agg_mismatches += _aggregate_mismatches(frame, t)
    if report.agg_mismatches:
        report.problems.append("aggregate level sizes differ from venue sums")
    return report
