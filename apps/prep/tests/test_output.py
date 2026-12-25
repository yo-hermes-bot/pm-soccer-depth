from __future__ import annotations

import json
from pathlib import Path

import polars as pl

from prep.cli import main
from prep.config import GameConfig, InstrumentSpec
from prep.constants import AGGREGATE_VENUE
from prep.output import build_meta, derive_score, output_schema, write_game
from prep.timeline import match_phases_from_events, parse_iso_ms
from prep.validate import validate_outcome


def _game() -> GameConfig:
    return GameConfig(
        slug="g",
        match_id="42",
        home_team="Home FC",
        away_team="Away FC",
        ingest_config=Path("unused.toml"),
        timeline=None,
        mappings=(
            InstrumentSpec("pascal", "home", "H", "H", "pair_first"),
            InstrumentSpec("pascal", "draw", "D", "D", "pair_first"),
            InstrumentSpec("pascal", "away", "A", "A", "pair_first"),
        ),
        home_team_id="10",
        away_team_id="20",
    )


def _events() -> list[dict]:
    return [
        {"eventType": "FIRST_HALF_START", "isoTimestampUtc": "2026-12-19T10:00:00.000Z", "tag": "phase", "periodId": "1", "minutes": 0},
        {"eventType": "GOAL", "isoTimestampUtc": "2026-12-19T10:10:00.000Z", "tag": "goals", "periodId": "1", "minutes": 10, "teamId": "10", "playerId": "7"},
        {"eventType": "VAR_GOAL_DISALLOWED", "isoTimestampUtc": "2026-12-19T10:11:00.000Z", "tag": "disallowed goals", "periodId": "1", "minutes": 10, "teamId": "10", "playerId": "7"},
        {"eventType": "GOAL", "isoTimestampUtc": "2026-12-19T10:20:00.000Z", "tag": "goals", "periodId": "1", "minutes": 20, "teamId": "20", "playerId": "8"},
        {"eventType": "SECOND_HALF_END", "isoTimestampUtc": "2026-12-19T11:00:00.000Z", "tag": "phase", "periodId": "2", "minutes": 90},
    ]


def _frame(n_seconds: int = 2) -> pl.DataFrame:
    rows = []
    for t in range(n_seconds):
        for venue in ("pascal", AGGREGATE_VENUE):
            rows.append(
                {
                    "t": t,
                    "venue": venue,
                    "mid_c": 50.0,
                    "best_bid_c": 49.0,
                    "best_ask_c": 51.0,
                    "touch_spread_c": 2.0,
                    "spread_10_c": 2.0,
                    "buy_slip_10_c": 0.0,
                    "buy_slip_100_c": 0.0,
                    "buy_slip_1000_c": 0.0,
                    "sell_slip_10_c": 0.0,
                    "sell_slip_100_c": 0.0,
                    "sell_slip_1000_c": 0.0,
                    "buy_slip_from_mid_10_c": 1.0,
                    "buy_slip_from_mid_100_c": 1.0,
                    "buy_slip_from_mid_1000_c": 1.0,
                    "sell_slip_from_mid_10_c": 1.0,
                    "sell_slip_from_mid_100_c": 1.0,
                    "sell_slip_from_mid_1000_c": 1.0,
                    "liq_5c_usd": 1.0,
                    "n_bid_levels": 1,
                    "n_ask_levels": 1,
                    "last_update_age_s": t,
                    "bid_px_micros": [490_000],
                    "bid_sz_micros": [10],
                    "ask_px_micros": [510_000],
                    "ask_sz_micros": [10],
                    "heat_bins_bid_usd": [0.0] * 101,
                    "heat_bins_ask_usd": [0.0] * 101,
                }
            )
    return pl.DataFrame(rows)


def test_derive_score_counts_and_cancels_disallowed() -> None:
    score, warnings = derive_score(_events(), _game())
    assert score == {"home": 0, "away": 1}
    assert warnings == []

    warning_score, warning_list = derive_score(
        [{"eventType": "GOAL_DISALLOWED", "teamId": "10", "minutes": 94}], _game()
    )
    assert warning_score == {"home": 0, "away": 0}
    assert len(warning_list) == 1


def test_output_schema_matches_contract() -> None:
    schema = output_schema()
    assert schema["t"] == pl.Int32
    assert schema["venue"] == pl.Int8
    assert schema["mid_c"] == pl.Float32
    assert schema["touch_spread_c"] == pl.Float32
    assert schema["buy_slip_from_mid_1000_c"] == pl.Float32
    assert schema["sell_slip_from_mid_10_c"] == pl.Float32
    assert schema["n_bid_levels"] == pl.Int32
    assert schema["n_ask_levels"] == pl.Int32
    assert schema["last_update_age_s"] == pl.Int32
    assert schema["bid_px_micros"] == pl.List(pl.Int64)
    assert schema["heat_bins_bid_usd"] == pl.List(pl.Float32)
    assert schema["heat_bins_ask_usd"] == pl.List(pl.Float32)


def test_build_meta_contains_events_teams_venues_and_window() -> None:
    events = _events()
    phases = match_phases_from_events(events)
    from prep.grid import Window

    window = Window(
        target_start_ms=parse_iso_ms("2026-12-19T09:30:00.000Z"),
        target_end_ms=parse_iso_ms("2026-12-19T11:30:00.000Z"),
        first_book_ms=parse_iso_ms("2026-12-19T09:30:00.000Z"),
        last_book_ms=parse_iso_ms("2026-12-19T11:30:00.000Z"),
        start_sec=parse_iso_ms("2026-12-19T09:30:00.000Z") // 1000,
        end_sec=parse_iso_ms("2026-12-19T11:30:00.000Z") // 1000,
        phases=phases,
    )
    meta = build_meta(
        game=_game(),
        events=events,
        window=window,
        outcome_frames={"home": _frame()},
        stats=None,
        canonical_data=None,
        score={"home": 0, "away": 1},
        warnings=["pascal: low data"],
    )
    assert meta["game"] == "g"
    assert meta["match_id"] == 42
    assert meta["n_seconds"] == window.n_seconds
    assert meta["final_score"] == {"home": 0, "away": 1}
    assert [v["slug"] for v in meta["venues"]] == ["pascal", "all"]
    assert meta["venues"][-1]["index"] == 1
    assert meta["team_names"] == {"10": "Home FC", "20": "Away FC"}
    goal = next(e for e in meta["events"] if e["type"] == "GOAL" and e["side"] == "home")
    assert goal["team_name"] == "Home FC"
    assert goal["label"] == "Goal"
    assert goal["t_sec"] == 40 * 60


def _window_from_events(events: list[dict]) -> object:
    from prep.grid import Window

    phases = match_phases_from_events(events)
    return Window(
        target_start_ms=parse_iso_ms("2026-12-19T09:30:00.000Z"),
        target_end_ms=parse_iso_ms("2026-12-19T11:30:00.000Z"),
        first_book_ms=parse_iso_ms("2026-12-19T09:30:00.000Z"),
        last_book_ms=parse_iso_ms("2026-12-19T11:30:00.000Z"),
        start_sec=parse_iso_ms("2026-12-19T09:30:00.000Z") // 1000,
        end_sec=parse_iso_ms("2026-12-19T11:30:00.000Z") // 1000,
        phases=phases,
    )


def test_build_meta_phases_running_score_and_stretches() -> None:
    events = _events()
    meta = build_meta(
        game=_game(),
        events=events,
        window=_window_from_events(events),
        outcome_frames={"home": _frame()},
        stats=None,
        canonical_data=None,
        score={"home": 0, "away": 1},
        warnings=[],
    )
    assert meta["phases"] == {
        "kickoff_sec": 1800,
        "half_time_sec": None,
        "second_half_sec": None,
        "full_time_sec": 5400,
    }
    running = [(e["home_score"], e["away_score"]) for e in meta["events"]]
    assert running == [(0, 0), (1, 0), (1, 0), (1, 1), (1, 1)]
    assert meta["score_stretches"] == [
        {"from_sec": 1800, "to_sec": 2400, "home": 0, "away": 0},
        {"from_sec": 2400, "to_sec": 3000, "home": 1, "away": 0},
        {"from_sec": 3000, "to_sec": 5400, "home": 1, "away": 1},
    ]
    assert meta["venues"][0]["outcomes_available"] == {
        "home": True,
        "draw": True,
        "away": True,
    }
    assert meta["venues"][-1]["outcomes_available"] == {
        "home": True,
        "draw": True,
        "away": True,
    }
    assert meta["warnings"] == []


def test_build_meta_stretches_pre_kickoff_and_post_full_time_goals() -> None:
    events = [
        {"eventType": "GOAL", "isoTimestampUtc": "2026-12-19T09:59:00.000Z", "tag": "goals", "periodId": "1", "minutes": 0, "teamId": "20", "playerId": "8"},
        {"eventType": "FIRST_HALF_START", "isoTimestampUtc": "2026-12-19T10:00:00.000Z", "tag": "phase", "periodId": "1", "minutes": 0},
        {"eventType": "GOAL", "isoTimestampUtc": "2026-12-19T10:10:00.000Z", "tag": "goals", "periodId": "1", "minutes": 10, "teamId": "10", "playerId": "7"},
        {"eventType": "SECOND_HALF_END", "isoTimestampUtc": "2026-12-19T11:00:00.000Z", "tag": "phase", "periodId": "2", "minutes": 90},
        {"eventType": "GOAL", "isoTimestampUtc": "2026-12-19T11:05:00.000Z", "tag": "goals", "periodId": "2", "minutes": 95, "teamId": "20", "playerId": "8"},
    ]
    meta = build_meta(
        game=_game(),
        events=events,
        window=_window_from_events(events),
        outcome_frames={"home": _frame()},
        stats=None,
        canonical_data=None,
        score={"home": 1, "away": 1},
        warnings=[],
    )
    assert meta["score_stretches"] == [
        {"from_sec": 1800, "to_sec": 2400, "home": 0, "away": 1},
        {"from_sec": 2400, "to_sec": 5400, "home": 1, "away": 1},
    ]
    assert (meta["events"][-1]["home_score"], meta["events"][-1]["away_score"]) == (1, 2)


def test_build_meta_missing_full_time_gives_no_stretches() -> None:
    events = [e for e in _events() if e["eventType"] != "SECOND_HALF_END"]
    meta = build_meta(
        game=_game(),
        events=events,
        window=_window_from_events(_events()),
        outcome_frames={"home": _frame()},
        stats=None,
        canonical_data=None,
        score={"home": 0, "away": 1},
        warnings=[],
    )
    assert meta["phases"]["full_time_sec"] is None
    assert meta["score_stretches"] == []


def test_build_meta_outcomes_available_and_warnings_deduped() -> None:
    game = GameConfig(
        slug="g",
        match_id="42",
        home_team="Home FC",
        away_team="Away FC",
        ingest_config=Path("unused.toml"),
        timeline=None,
        mappings=(
            InstrumentSpec("pascal", "home", "", "", "pair_first"),
            InstrumentSpec("pascal", "away", "A", "A", "pair_first"),
        ),
        home_team_id="10",
        away_team_id="20",
    )
    meta = build_meta(
        game=game,
        events=_events(),
        window=_window_from_events(_events()),
        outcome_frames={"home": _frame()},
        stats=None,
        canonical_data=None,
        score={"home": 0, "away": 1},
        warnings=["pascal: draw market not ingested"],
    )
    assert meta["venues"][0]["outcomes_available"] == {
        "home": False,
        "draw": False,
        "away": True,
    }
    assert meta["venues"][-1]["outcomes_available"] == {
        "home": True,
        "draw": True,
        "away": True,
    }
    assert meta["warnings"].count("pascal: home market not ingested") == 1
    assert meta["warnings"].count("pascal: draw market not ingested") == 1
    assert len(meta["warnings"]) == len(set(meta["warnings"]))


def test_validate_outcome_ok_and_flags_bad_rows() -> None:
    frame = _frame()
    report = validate_outcome("home", frame, n_seconds=2, n_venues=2, sample_step=1)
    assert report.ok
    assert report.agg_mismatches == 0

    bad = frame.filter(~((pl.col("venue") == "pascal") & (pl.col("t") == 1)))
    report = validate_outcome("home", bad, n_seconds=2, n_venues=2, sample_step=1)
    assert not report.ok

    crossed = frame.with_columns(
        pl.when(pl.col("venue") == "pascal")
        .then(pl.lit(52.0))
        .otherwise(pl.col("best_bid_c"))
        .alias("best_bid_c")
    )
    report = validate_outcome("home", crossed, n_seconds=2, n_venues=2, sample_step=1)
    assert report.ok
    assert report.crossed == 2


def test_write_game_writes_numeric_venues_and_meta(tmp_path: Path) -> None:
    from prep.grid import Window

    events = _events()
    phases = match_phases_from_events(events)
    window = Window(
        target_start_ms=parse_iso_ms("2026-12-19T09:30:00.000Z"),
        target_end_ms=parse_iso_ms("2026-12-19T11:30:00.000Z"),
        first_book_ms=parse_iso_ms("2026-12-19T09:30:00.000Z"),
        last_book_ms=parse_iso_ms("2026-12-19T11:30:00.000Z"),
        start_sec=parse_iso_ms("2026-12-19T09:30:00.000Z") // 1000,
        end_sec=parse_iso_ms("2026-12-19T11:30:00.000Z") // 1000,
        phases=phases,
    )
    frames = {"home": _frame()}
    meta = build_meta(
        game=_game(),
        events=events,
        window=window,
        outcome_frames=frames,
        stats=None,
        canonical_data=None,
        score={"home": 0, "away": 1},
        warnings=[],
    )
    paths = write_game(tmp_path, _game(), frames, meta)
    parquet_path = tmp_path / "g" / "home.parquet"
    assert parquet_path in paths
    out = pl.read_parquet(parquet_path)
    assert out.schema["venue"] == pl.Int8
    assert out.schema["t"] == pl.Int32
    assert out["venue"].to_list() == sorted(out["venue"].to_list())
    assert out.schema["heat_bins_bid_usd"] == pl.List(pl.Float32)
    assert out["heat_bins_bid_usd"].to_list()[0] == [0.0] * 101
    payload = json.loads((tmp_path / "g" / "meta.json").read_text())
    assert payload["venues"][0]["slug"] == "pascal"


def test_build_cli_synthetic_writes_outputs(tmp_path: Path) -> None:
    timeline = tmp_path / "timeline.json"
    timeline.write_text(
        json.dumps(
            [
                {"eventType": "FIRST_HALF_START", "isoTimestampUtc": "2026-12-19T10:00:00.000Z", "tag": "phase", "periodId": "1", "minutes": 0},
                {"eventType": "SECOND_HALF_END", "isoTimestampUtc": "2026-12-19T11:00:00.000Z", "tag": "phase", "periodId": "2", "minutes": 90},
            ]
        )
    )
    (tmp_path / "ingest.toml").write_text("[ingest.pascal]\nsymbols = [\"H\", \"D\", \"A\"]\n")
    (tmp_path / "games.toml").write_text(
        f"""
[games.demo]
match_id = "42"
home_team = "Home"
away_team = "Away"
home_team_id = "10"
away_team_id = "20"
ingest_config = "ingest.toml"
timeline = "{timeline}"
""".strip()
    )
    parquet_dir = tmp_path / "parquet"
    parquet_dir.mkdir()
    bids = [{"price": 500_000, "size": 20_000_000}]
    asks = [{"price": 510_000, "size": 20_000_000}]
    schema = {
        "ts_exchange_ms": pl.Int64,
        "ts_recv_ms": pl.Int64,
        "venue": pl.String,
        "instrument": pl.String,
        "seq": pl.Int64,
        "best_bid_micros": pl.Int64,
        "best_ask_micros": pl.Int64,
        "bids": pl.List(pl.Struct({"price": pl.Int64, "size": pl.Int64})),
        "asks": pl.List(pl.Struct({"price": pl.Int64, "size": pl.Int64})),
    }
    ts = parse_iso_ms("2026-12-19T10:10:00.000Z")
    pl.DataFrame(
        {
            "ts_exchange_ms": [ts, ts],
            "ts_recv_ms": [ts + 1, ts + 2],
            "venue": ["pascal", "pascal"],
            "instrument": ["H", "H"],
            "seq": [1, 1],
            "best_bid_micros": [500_000, 480_000],
            "best_ask_micros": [510_000, 490_000],
            "bids": [bids, bids],
            "asks": [asks, asks],
        },
        schema=schema,
    ).write_parquet(parquet_dir / "book_20261219_10.parquet")

    out_dir = tmp_path / "processed"
    exit_code = main(
        [
            "build",
            "--games",
            str(tmp_path / "games.toml"),
            "--parquet",
            str(parquet_dir),
            "--out",
            str(out_dir),
        ]
    )
    assert exit_code == 0
    assert (out_dir / "demo" / "home.parquet").exists()
    assert (out_dir / "demo" / "draw.parquet").exists()
    assert (out_dir / "demo" / "away.parquet").exists()
    meta = json.loads((out_dir / "demo" / "meta.json").read_text())
    assert meta["game"] == "demo"
    assert meta["match_id"] == 42
    assert meta["venues"][-1]["slug"] == AGGREGATE_VENUE
    assert meta["final_score"] == {"home": 0, "away": 0}
    index = json.loads((out_dir / "index.json").read_text())
    assert index["games"][0]["slug"] == "demo"
