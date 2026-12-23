from __future__ import annotations

from pathlib import Path

import polars as pl
import pytest

from prep.cli import main
from prep.config import GameConfig, InstrumentSpec
from prep.constants import MICROS
from prep.grid import GRID_SCHEMA, Window, build_outcome_grid, compute_window
from prep.metrics import average_fill_price_micros, compute_snapshot_metrics
from prep.timeline import MatchPhases, parse_iso_ms


def make_phases(kickoff_iso: str, fulltime_iso: str) -> MatchPhases:
    return MatchPhases(
        kickoff_ms=parse_iso_ms(kickoff_iso),
        kickoff_iso=kickoff_iso,
        fulltime_ms=parse_iso_ms(fulltime_iso),
        fulltime_iso=fulltime_iso,
    )


def canonical_with_time(rows: list[tuple]) -> pl.DataFrame:
    return pl.DataFrame(
        rows,
        schema=[
            "game",
            "outcome",
            "venue",
            "ts_exchange_ms",
            "ts_recv_ms",
            "bids",
            "asks",
        ],
        orient="row",
    )


def level(price: int, size: int) -> dict[str, int]:
    return {"price": price, "size": size}


def test_average_fill_price_walks_levels_and_returns_none_when_unfillable() -> None:
    levels = [(500_000, 10_000_000), (600_000, 10_000_000)]
    # Each level has $5 notional; $10 fills both, average price is cost / shares.
    avg = average_fill_price_micros(levels, 10)
    expected = 10 * MICROS * MICROS / (
        5 * MICROS * MICROS / 500_000 + 5 * MICROS * MICROS / 600_000
    )
    assert avg == pytest.approx(expected)
    assert avg == pytest.approx(545_454.5454545, rel=1e-9)
    # Levels hold $5 + $6 = $11 notional.
    assert average_fill_price_micros(levels, 11.01) is None
    assert average_fill_price_micros([], 10) is None


def test_compute_snapshot_metrics_known_book() -> None:
    bids = [(500_000, 20_000_000), (490_000, 20_000_000)]
    asks = [(510_000, 20_000_000), (520_000, 20_000_000)]
    metrics = compute_snapshot_metrics(bids, asks)

    assert metrics["best_bid_c"] == pytest.approx(50.0)
    assert metrics["best_ask_c"] == pytest.approx(51.0)
    assert metrics["mid_c"] == pytest.approx(50.5)
    assert metrics["spread_10_c"] == pytest.approx(1.0)
    assert metrics["buy_slip_10_c"] == pytest.approx(0.0)
    assert metrics["sell_slip_10_c"] == pytest.approx(0.0)
    # $100 cannot be filled by ~$20/side.
    assert metrics["buy_slip_100_c"] is None
    assert metrics["sell_slip_1000_c"] is None
    assert metrics["liq_5c_usd"] == pytest.approx(40.4)


def test_compute_snapshot_metrics_empty_side_nulls_mid_and_liquidity() -> None:
    metrics = compute_snapshot_metrics([], [(510_000, 20_000_000)])
    assert metrics["best_bid_c"] is None
    assert metrics["best_ask_c"] == pytest.approx(51.0)
    assert metrics["mid_c"] is None
    assert metrics["liq_5c_usd"] is None
    assert metrics["spread_10_c"] is None
    assert metrics["buy_slip_10_c"] == pytest.approx(0.0)
    assert metrics["sell_slip_10_c"] is None


def test_compute_window_intersects_target_with_book_coverage() -> None:
    phases = make_phases("2026-12-19T10:00:00.000Z", "2026-12-19T11:00:00.000Z")
    rows = [
        ("g", "home", "pascal", 0, parse_iso_ms("2026-12-19T09:45:00.900Z"), [], []),
        ("g", "home", "pascal", parse_iso_ms("2026-12-19T11:10:00.100Z"), 0, [], []),
    ]
    window = compute_window(canonical_with_time(rows), phases)

    assert window.target_start_ms == parse_iso_ms("2026-12-19T09:30:00.000Z")
    assert window.target_end_ms == parse_iso_ms("2026-12-19T11:30:00.000Z")
    assert window.start_sec == parse_iso_ms("2026-12-19T09:45:00.000Z") // 1000
    assert window.end_sec == parse_iso_ms("2026-12-19T11:10:00.000Z") // 1000
    assert window.n_seconds == 85 * 60 + 1


def test_build_outcome_grid_buckets_last_row_and_forward_fills() -> None:
    game = GameConfig(
        slug="g",
        match_id="1",
        home_team="Home",
        away_team="Away",
        ingest_config=Path("unused"),
        timeline=None,
        mappings=(InstrumentSpec("pascal", "home", "SYM", "SYM", "pair_first"),),
    )
    phases = make_phases("2026-12-19T10:00:00.000Z", "2026-12-19T11:00:00.000Z")

    snap_a_bids = [level(500_000, 20_000_000)]
    snap_a_asks = [level(510_000, 20_000_000)]
    snap_b_bids = [level(600_000, 20_000_000)]
    snap_b_asks = [level(610_000, 20_000_000)]
    snap_c_bids = [level(700_000, 20_000_000)]
    snap_c_asks = [level(710_000, 20_000_000)]

    canonical = canonical_with_time(
        [
            # Same second 1: two rows; later exchange ts wins (B).
            ("g", "home", "pascal", 1_100, 1_101, snap_a_bids, snap_a_asks),
            ("g", "home", "pascal", 1_500, 1_501, snap_b_bids, snap_b_asks),
            # Second 4: exchange ts 0 -> recv fallback.
            ("g", "home", "pascal", 0, 4_200, snap_c_bids, snap_c_asks),
        ]
    )
    window = Window(
        target_start_ms=0,
        target_end_ms=10_000,
        first_book_ms=1_100,
        last_book_ms=4_200,
        start_sec=0,
        end_sec=5,
        phases=phases,
    )

    grid = build_outcome_grid(canonical, [game], "g", "home", window)
    assert grid.height == 6
    assert list(grid.columns) == list(GRID_SCHEMA.keys())
    rows = grid.to_dicts()

    # t=0 is before the first snapshot -> null values.
    assert rows[0]["mid_c"] is None
    assert rows[0]["bid_px_micros"] is None
    # t=1 uses snapshot B (last row in second 1), forward-filled through t=3.
    assert rows[1]["mid_c"] == pytest.approx(60.5)
    assert rows[1]["bid_px_micros"] == [600_000]
    assert rows[2]["mid_c"] == pytest.approx(60.5)
    assert rows[3]["mid_c"] == pytest.approx(60.5)
    # t=4 uses snapshot C via ts_recv_ms fallback, also filled to t=5.
    assert rows[4]["mid_c"] == pytest.approx(70.5)
    assert rows[5]["mid_c"] == pytest.approx(70.5)


def test_sample_cli_prints_sampled_seconds(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    timeline = tmp_path / "timeline.json"
    timeline.write_text(
        """
[
  {"eventType": "FIRST_HALF_START", "isoTimestampUtc": "2026-12-19T10:00:00.000Z"},
  {"eventType": "SECOND_HALF_END", "isoTimestampUtc": "2026-12-19T11:00:00.000Z"}
]
""".strip()
    )
    (tmp_path / "ingest.toml").write_text("[ingest.pascal]\nsymbols = [\"H\", \"D\", \"A\"]\n")
    (tmp_path / "games.toml").write_text(
        f"""
[games.demo]
match_id = "42"
home_team = "Home"
away_team = "Away"
ingest_config = "ingest.toml"
timeline = "{timeline}"
""".strip()
    )
    parquet_dir = tmp_path / "parquet"
    parquet_dir.mkdir()
    bids_a = [level(500_000, 20_000_000)]
    asks_a = [level(510_000, 20_000_000)]
    bids_b = [level(520_000, 20_000_000)]
    asks_b = [level(530_000, 20_000_000)]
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
    pl.DataFrame(
        {
            "ts_exchange_ms": [parse_iso_ms("2026-12-19T10:10:00.000Z")] * 2,
            "ts_recv_ms": [parse_iso_ms("2026-12-19T10:10:00.001Z")] * 2,
            "venue": ["pascal", "pascal"],
            "instrument": ["H", "H"],
            "seq": [1, 1],
            "best_bid_micros": [500_000, 480_000],
            "best_ask_micros": [510_000, 490_000],
            "bids": [bids_a, bids_a],
            "asks": [asks_a, asks_a],
        },
        schema=schema,
    ).write_parquet(parquet_dir / "book_20261219_10.parquet")
    # Second snapshot one minute later, paired Yes/No.
    pl.DataFrame(
        {
            "ts_exchange_ms": [parse_iso_ms("2026-12-19T10:11:00.000Z")] * 2,
            "ts_recv_ms": [parse_iso_ms("2026-12-19T10:11:00.001Z")] * 2,
            "venue": ["pascal", "pascal"],
            "instrument": ["H", "H"],
            "seq": [2, 2],
            "best_bid_micros": [520_000, 460_000],
            "best_ask_micros": [530_000, 470_000],
            "bids": [bids_b, bids_b],
            "asks": [asks_b, asks_b],
        },
        schema=schema,
    ).write_parquet(parquet_dir / "book_20261219_10_001.parquet")

    exit_code = main(
        [
            "sample",
            "--games",
            str(tmp_path / "games.toml"),
            "--parquet",
            str(parquet_dir),
            "--game",
            "demo",
            "--outcome",
            "home",
            "--t",
            "0",
        ]
    )

    assert exit_code == 0
    out = capsys.readouterr().out
    assert "prep sample - demo / home" in out
    assert "pascal" in out
    assert "50.500" in out
    assert "500000x20000000" in out
    assert not (tmp_path / "processed").exists()
