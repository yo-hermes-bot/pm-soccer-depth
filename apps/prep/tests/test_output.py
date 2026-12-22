"""Tests for meta generation and validation."""

import polars as pl

from prep.config import GameConfig
from prep.output import derive_score, output_schema
from prep.timeline import Timeline
from prep.validate import validate_outcome


def _game():
    return GameConfig(
        slug="g",
        ingest_config=None,  # type: ignore[arg-type]
        match_id=1,
        timeline=None,  # type: ignore[arg-type]
        home_team="Home FC",
        away_team="Away FC",
        home_team_id="10",
        away_team_id="20",
    )


def _timeline(events):
    return Timeline(kickoff_ms=0, fulltime_ms=1000, events=events)


def test_derive_score_counts_goals():
    timeline = _timeline(
        [
            {"eventType": "GOAL", "teamId": "10", "minutes": 10},
            {"eventType": "GOAL", "teamId": "20", "minutes": 20},
            {"eventType": "GOAL", "teamId": "10", "minutes": 30},
        ]
    )
    score, warnings = derive_score(timeline, _game())
    assert score == {"home": 2, "away": 1}
    assert warnings == []


def test_derive_score_cancels_disallowed_goal():
    timeline = _timeline(
        [
            {"eventType": "GOAL", "teamId": "10", "minutes": 10},
            {"eventType": "VAR_GOAL_DISALLOWED", "teamId": "10", "minutes": 10},
            {"eventType": "GOAL", "teamId": "20", "minutes": 20},
        ]
    )
    score, warnings = derive_score(timeline, _game())
    assert score == {"home": 0, "away": 1}
    assert warnings == []


def test_derive_score_warns_on_unmatched_disallowed():
    timeline = _timeline(
        [{"eventType": "GOAL_DISALLOWED", "teamId": "10", "minutes": 94}]
    )
    score, warnings = derive_score(timeline, _game())
    assert score == {"home": 0, "away": 0}
    assert len(warnings) == 1


def test_output_schema_columns():
    schema = output_schema()
    assert schema["t"] == pl.Int32
    assert schema["venue"] == pl.Int8
    assert schema["mid_c"] == pl.Float32
    assert schema["bid_px_micros"] == pl.List(pl.Int64)


def _frame(n_seconds=2):
    rows = []
    for t in range(n_seconds):
        for venue in ("a", "all"):
            rows.append(
                {
                    "t": t,
                    "venue": venue,
                    "mid_c": 50.0,
                    "best_bid_c": 49.0,
                    "best_ask_c": 51.0,
                    "spread_10_c": 2.0,
                    "buy_slip_10_c": 0.0,
                    "buy_slip_100_c": 0.0,
                    "buy_slip_1000_c": 0.0,
                    "sell_slip_10_c": 0.0,
                    "sell_slip_100_c": 0.0,
                    "sell_slip_1000_c": 0.0,
                    "liq_5c_usd": 1.0,
                    "bid_px_micros": [490_000],
                    "bid_sz_micros": [10],
                    "ask_px_micros": [510_000],
                    "ask_sz_micros": [10],
                }
            )
    return pl.DataFrame(rows)


def test_validate_outcome_ok():
    frame = _frame()
    report = validate_outcome("home", frame, n_seconds=2, n_venues=2, sample_step=1)
    assert report.ok
    assert report.agg_mismatches == 0


def test_validate_outcome_flags_bad_rows():
    frame = _frame().filter(~((pl.col("venue") == "a") & (pl.col("t") == 1)))
    report = validate_outcome("home", frame, n_seconds=2, n_venues=2, sample_step=1)
    assert not report.ok
