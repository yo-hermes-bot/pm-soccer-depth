"""Unit tests for the 1 s grid."""

import polars as pl

from prep.grid import Window, bucket, compute_window, fill_grid


def test_compute_window_intersects_match_and_data():
    window = compute_window(
        kickoff_ms=1_000_000,
        fulltime_ms=2_000_000,
        first_ts_ms=0,
        last_ts_ms=3_000_000,
    )
    assert (window.start_sec, window.end_sec) == (0, 3000)
    assert window.n_seconds == 3001


def test_compute_window_truncates_to_data():
    window = compute_window(
        kickoff_ms=1_000_000,
        fulltime_ms=2_000_000,
        first_ts_ms=500_000,
        last_ts_ms=1_500_000,
    )
    assert (window.start_sec, window.end_sec) == (500, 1500)


def test_bucket_keeps_last_snapshot_per_second():
    frame = pl.DataFrame(
        {
            "venue": ["a", "a", "a", "b"],
            "sec": [1, 1, 2, 1],
            "t_ms": [1200, 1500, 2100, 1000],
            "ts_recv_ms": [1201, 1501, 2101, 1001],
            "row_nr": [0, 1, 2, 3],
            "value": [10, 20, 30, 40],
        }
    )
    out = bucket(frame).sort(["venue", "sec"])
    assert out["value"].to_list() == [20, 30, 40]


def test_fill_grid_forward_fills_and_leaves_leading_nulls():
    frame = pl.DataFrame(
        {
            "sec": [2, 4],
            "venue": ["a", "a"],
            "value": [20.0, 40.0],
        }
    )
    window = Window(start_sec=1, end_sec=5)
    out = fill_grid(frame, window, ["value"]).sort("t")
    assert out["t"].to_list() == [0, 1, 2, 3, 4]
    assert out["value"].to_list() == [None, 20.0, 20.0, 40.0, 40.0]
