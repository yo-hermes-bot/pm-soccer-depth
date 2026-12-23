from __future__ import annotations

from pathlib import Path

import polars as pl
import pytest

from prep.canonical import canonicalize_books, load_book_frame
from prep.cli import main
from prep.config import GameConfig, InstrumentSpec, parse_ingest_config
from prep.report import compute_stats


def make_game(mappings: tuple[InstrumentSpec, ...]) -> GameConfig:
    return GameConfig(
        slug="test-game",
        match_id="1",
        home_team="Home",
        away_team="Away",
        ingest_config=Path("unused.toml"),
        timeline=None,
        mappings=mappings,
    )


def make_frame(rows: list[tuple]) -> pl.DataFrame:
    return pl.DataFrame(
        rows,
        schema=[
            "ts_exchange_ms",
            "ts_recv_ms",
            "venue",
            "instrument",
            "seq",
            "best_bid_micros",
            "best_ask_micros",
        ],
        orient="row",
    )


def test_parse_ingest_config_maps_outcomes_and_warns_missing_draw(tmp_path: Path) -> None:
    config = tmp_path / "ingest.toml"
    config.write_text(
        """
[ingest.hyperliquid]
outcome_ids = [71554, 71555, 71556]

[ingest.polymarket]
tokens = ["h-yes", "h-no", "d-yes", "d-no", "a-yes", "a-no"]

[ingest.limitless]
slugs = ["home-slug", "away-slug"]

[[ingest.magicmarkets.events]]
sport = "fb"
event_id = "e1"
bet_type = "for,h"

[[ingest.magicmarkets.events]]
sport = "fb"
event_id = "e1"
bet_type = "for,d"

[[ingest.magicmarkets.events]]
sport = "fb"
event_id = "e1"
bet_type = "for,a"
""".strip()
    )

    specs, warnings = parse_ingest_config("test-game", config)
    by_key = {(spec.venue, spec.outcome): spec for spec in specs}

    assert by_key[("hyperliquid", "home")].instrument == "#715540"
    assert by_key[("hyperliquid", "home")].no_instrument == "#715541"
    assert by_key[("hyperliquid", "draw")].instrument == "#715550"
    assert by_key[("polymarket", "draw")].instrument == "d-yes"
    assert by_key[("polymarket", "draw")].no_instrument == "d-no"
    assert by_key[("limitless", "home")].instrument == "home-slug"
    assert by_key[("limitless", "away")].instrument == "away-slug"
    assert ("limitless", "draw") not in by_key
    assert by_key[("magicmarkets", "away")].instrument == "fb:e1:for,a"
    assert "limitless: draw market not ingested" in warnings


def test_canonicalize_selects_yes_and_validates_pairs() -> None:
    game = make_game(
        (
            InstrumentSpec("hyperliquid", "home", "#10", "#11", "coin_suffix_0"),
            InstrumentSpec("polymarket", "home", "yes-token", "no-token", "token_even"),
            InstrumentSpec("pascal", "home", "SYM", "SYM", "pair_first"),
        )
    )
    frame = make_frame(
        [
            # hyperliquid Yes + No
            (1000, 1001, "hyperliquid", "#10", 1, 400000, 420000),
            (1000, 1002, "hyperliquid", "#11", 2, 580000, 600000),
            # polymarket Yes + No
            (2000, 2001, "polymarket", "yes-token", 3, 500000, 520000),
            (2000, 2002, "polymarket", "no-token", 4, 480000, 500000),
            # pascal Yes then No, same seq
            (3000, 3001, "pascal", "SYM", 5, 505000, 512000),
            (3000, 3002, "pascal", "SYM", 5, 488000, 495000),
        ]
    )

    result = canonicalize_books(frame, [game])
    canonical = result.canonical

    assert canonical.height == 3
    assert canonical["instrument"].to_list() == ["#10", "yes-token", "SYM"]
    pascal_row = canonical.filter(pl.col("venue") == "pascal").row(0, named=True)
    assert pascal_row["best_bid_micros"] == 505000
    assert pascal_row["best_ask_micros"] == 512000

    pascal_validation = result.pair_validations["pascal"]
    assert pascal_validation.raw_rows == 2
    assert pascal_validation.pairs == 1
    assert pascal_validation.unpaired == 0
    assert pascal_validation.seq_mismatches == 0
    assert pascal_validation.ts_mismatches == 0
    assert pascal_validation.mid_sum_anomalies == 0
    assert pascal_validation.max_mid_sum_error_micros == 0.0

    assert result.direct_validations["hyperliquid"].complete_pairs == 1
    assert result.direct_validations["hyperliquid"].count_mismatches == 0
    assert result.direct_validations["polymarket"].complete_pairs == 1
    assert result.warnings == []


def test_canonicalize_flags_unpaired_and_mid_sum_anomalies() -> None:
    game = make_game((InstrumentSpec("pascal", "home", "SYM", "SYM", "pair_first"),))
    frame = make_frame(
        [
            # Yes/No mid sum is 0.99 (off by 1 cent) and seq differs.
            (1000, 1001, "pascal", "SYM", 5, 500000, 510000),
            (1000, 1002, "pascal", "SYM", 6, 480000, 490000),
            # One dangling row at the end.
            (2000, 2003, "pascal", "SYM", 7, 500000, 510000),
        ]
    )

    result = canonicalize_books(frame, [game])
    validation = result.pair_validations["pascal"]

    assert validation.raw_rows == 3
    assert validation.pairs == 1
    assert validation.unpaired == 1
    assert validation.seq_mismatches == 1
    assert validation.mid_sum_anomalies == 1
    assert validation.max_mid_sum_error_micros == pytest.approx(10_000.0)
    assert result.canonical.height == 1
    assert result.warnings


def test_stats_use_recv_fallback_and_apply_low_data_flag() -> None:
    game = make_game((InstrumentSpec("sxbet", "home", "HASH", "HASH", "pair_first"),))
    frame = make_frame(
        [
            (0, 10_000, "sxbet", "HASH", 1, 500000, 510000),
            (0, 10_001, "sxbet", "HASH", 1, 480000, 490000),
        ]
    )
    result = canonicalize_books(frame, [game])
    stats = compute_stats(result.canonical, [game])

    cell = stats[("test-game", "home", "sxbet")]
    assert cell.rows == 1
    assert cell.fallback_rows == 1
    assert cell.active_seconds == 1
    assert cell.low_data is True


def test_inspect_cli_dry_run_on_synthetic_data(tmp_path: Path) -> None:
    (tmp_path / "ingest.toml").write_text(
        """
[ingest.hyperliquid]
outcome_ids = [1, 2, 3]

[ingest.pascal]
symbols = ["H", "D", "A"]
""".strip()
    )
    (tmp_path / "games.toml").write_text(
        """
[games.demo]
match_id = "42"
home_team = "Home"
away_team = "Away"
ingest_config = "ingest.toml"
""".strip()
    )
    parquet_dir = tmp_path / "parquet"
    parquet_dir.mkdir()
    make_frame(
        [
            (1_000, 1_001, "hyperliquid", "#10", 1, 500000, 510000),
            (1_000, 1_002, "hyperliquid", "#11", 1, 490000, 500000),
            (2_000, 2_001, "pascal", "H", 2, 505000, 512000),
            (2_000, 2_002, "pascal", "H", 2, 488000, 495000),
        ]
    ).write_parquet(parquet_dir / "book_20261219_12.parquet")

    exit_code = main(
        [
            "inspect",
            "--games",
            str(tmp_path / "games.toml"),
            "--parquet",
            str(parquet_dir),
        ]
    )

    assert exit_code == 0
    assert not (tmp_path / "processed").exists()


def test_load_book_frame_preserves_files_and_filters(tmp_path: Path) -> None:
    parquet_dir = tmp_path / "parquet"
    parquet_dir.mkdir()
    make_frame(
        [
            (1_000, 1_001, "pascal", "SYM", 1, 500000, 510000),
            (1_000, 1_002, "pascal", "SYM", 1, 480000, 490000),
        ]
    ).write_parquet(parquet_dir / "book_20261219_12.parquet")
    make_frame(
        [(1_000, 1_003, "pascal", "OTHER", 2, 400000, 410000)]
    ).write_parquet(parquet_dir / "book_20261219_12_001.parquet")

    game = make_game((InstrumentSpec("pascal", "home", "SYM", "SYM", "pair_first"),))
    frame, n_files = load_book_frame(parquet_dir, [game])

    assert n_files == 2
    assert frame.height == 2
    assert frame["instrument"].unique().to_list() == ["SYM"]
