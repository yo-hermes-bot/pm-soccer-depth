"""Tests for the aggregate pseudo-venue."""

import polars as pl

from prep.pipeline import aggregate


def _row(t, venue, bids, asks):
    return {
        "t": t,
        "venue": venue,
        "bid_px_micros": [p for p, _ in bids],
        "bid_sz_micros": [s for _, s in bids],
        "ask_px_micros": [p for p, _ in asks],
        "ask_sz_micros": [s for _, s in asks],
    }


def test_aggregate_sums_levels_at_same_price():
    frame = pl.DataFrame(
        [
            _row(0, "a", [(500_000, 5)], [(510_000, 7)]),
            _row(0, "b", [(500_000, 3), (490_000, 1)], [(510_000, 2), (520_000, 4)]),
        ]
    )
    out = aggregate(frame)
    agg = out.row(0, named=True)
    assert agg["venue"] == "all"
    assert agg["bid_px_micros"] == [500_000, 490_000]
    assert agg["bid_sz_micros"] == [8, 1]
    assert agg["ask_px_micros"] == [510_000, 520_000]
    assert agg["ask_sz_micros"] == [9, 4]
    assert agg["best_bid_c"] == 50.0
    assert agg["best_ask_c"] == 51.0


def test_aggregate_covers_every_second():
    frame = pl.DataFrame(
        [
            _row(0, "a", [(100, 5)], [(110, 7)]),
            _row(1, "a", [(101, 5)], [(111, 7)]),
            _row(2, "b", [(102, 5)], [(112, 7)]),
        ]
    )
    out = aggregate(frame).sort("t")
    assert out["t"].to_list() == [0, 1, 2]
    assert out["venue"].to_list() == ["all", "all", "all"]
    assert out["bid_px_micros"].to_list() == [[100], [101], [102]]
