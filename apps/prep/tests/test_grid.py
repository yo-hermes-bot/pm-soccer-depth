from __future__ import annotations

from pathlib import Path

import polars as pl
import pytest

from prep.cli import main
from prep.config import GameConfig, InstrumentSpec
from prep.constants import AGGREGATE_VENUE, MICROS
from prep.grid import (  # noqa: F401
    GRID_SCHEMA,
    Window,
    add_last_update_age_s,
    build_aggregate_rows,
    build_outcome_grid,
    compute_window,
)
from prep.heatmap_bins import heatmap_bins, snapshot_heatmap_bins
from prep.metrics import (
    average_fill_price_micros,
    compute_snapshot_metrics,
    last_update_ages,
)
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
    assert metrics["touch_spread_c"] == pytest.approx(1.0)
    assert metrics["spread_10_c"] == pytest.approx(1.0)
    assert metrics["buy_slip_10_c"] == pytest.approx(0.0)
    assert metrics["sell_slip_10_c"] == pytest.approx(0.0)
    # From-mid = |touch - mid| + walk; $100 cannot be filled by ~$20/side.
    assert metrics["buy_slip_from_mid_10_c"] == pytest.approx(0.5)
    assert metrics["sell_slip_from_mid_10_c"] == pytest.approx(0.5)
    assert metrics["buy_slip_100_c"] is None
    assert metrics["buy_slip_from_mid_100_c"] is None
    assert metrics["sell_slip_1000_c"] is None
    assert metrics["sell_slip_from_mid_1000_c"] is None
    assert metrics["liq_5c_usd"] == pytest.approx(40.4)
    assert metrics["n_bid_levels"] == 2
    assert metrics["n_ask_levels"] == 2


def test_compute_snapshot_metrics_empty_side_nulls_mid_and_liquidity() -> None:
    metrics = compute_snapshot_metrics([], [(510_000, 20_000_000)])
    assert metrics["best_bid_c"] is None
    assert metrics["best_ask_c"] == pytest.approx(51.0)
    assert metrics["mid_c"] is None
    assert metrics["liq_5c_usd"] is None
    assert metrics["touch_spread_c"] is None
    assert metrics["spread_10_c"] is None
    assert metrics["buy_slip_10_c"] == pytest.approx(0.0)
    # Mid missing => slip-from-mid null even though the buy walk fills.
    assert metrics["buy_slip_from_mid_10_c"] is None
    assert metrics["sell_slip_10_c"] is None
    assert metrics["sell_slip_from_mid_10_c"] is None
    assert metrics["n_bid_levels"] == 0
    assert metrics["n_ask_levels"] == 1


def test_compute_snapshot_metrics_level_counts_skip_nonpositive_levels() -> None:
    bids = [(500_000, 20_000_000), (0, 20_000_000), (490_000, 0), (480_000, -5)]
    asks = [(510_000, 20_000_000), (520_000, 0), (0, 10)]
    metrics = compute_snapshot_metrics(bids, asks)

    assert metrics["n_bid_levels"] == 1
    assert metrics["n_ask_levels"] == 1
    assert metrics["touch_spread_c"] == pytest.approx(1.0)


def test_heatmap_bins_edges() -> None:
    # 0.9c -> bin 0; notional = (0.9/100) x 1 share.
    bins = heatmap_bins([(9_000, 1_000_000)])
    assert len(bins) == 101
    assert bins[0] == pytest.approx(0.009)
    assert sum(bins[1:]) == 0.0

    # 100.0c -> bin 100; notional = (100/100) x 2 shares.
    bins = heatmap_bins([(1_000_000, 2_000_000)])
    assert bins[100] == pytest.approx(2.0)

    # Price above 100c clamps into bin 100.
    bins = heatmap_bins([(1_010_000, 1_000_000)])
    assert bins[100] == pytest.approx(1.01)

    # Two levels in one bin sum: 50.0c x1 + 50.5c x2 = 0.5 + 1.01.
    bins = heatmap_bins([(500_000, 1_000_000), (505_000, 2_000_000)])
    assert bins[50] == pytest.approx(1.51)

    # Non-positive price/size levels are skipped.
    bins = heatmap_bins([(0, 1_000_000), (500_000, 0), (-1, 1_000_000), (500_000, -1)])
    assert bins == [0.0] * 101

    # Empty side -> all-zero list.
    assert heatmap_bins([]) == [0.0] * 101

    # Per-side bins stay separate even at the same price.
    bid_bins, ask_bins = snapshot_heatmap_bins(
        [(500_000, 1_000_000)], [(500_000, 3_000_000)]
    )
    assert bid_bins[50] == pytest.approx(0.5)
    assert ask_bins[50] == pytest.approx(1.5)


def test_last_update_ages_unchanged_changed_gap_reset() -> None:
    book_a = (50.0, 51.0, [500_000], [20_000_000], [510_000], [20_000_000])
    # Same quotes, one size changed.
    book_b = (50.0, 51.0, [500_000], [19_000_000], [510_000], [20_000_000])
    # A None level list counts as empty, like the Vue sameLevels helper.
    empty_a = (None, 51.0, [], None, [510_000], [20_000_000])
    empty_b = (None, 51.0, None, [], [510_000], [20_000_000])

    assert last_update_ages([book_a, book_a, book_a, book_b, None, book_a]) == [
        0,
        1,
        2,
        0,
        None,
        0,
    ]
    assert last_update_ages([None, empty_a, empty_b]) == [None, 0, 1]


def test_add_last_update_age_s_per_venue_in_t_order() -> None:
    def book_row(t: int, bid_sz: int) -> dict:
        return {
            "t": t,
            "venue": "pascal",
            "best_bid_c": 50.0,
            "best_ask_c": 51.0,
            "bid_px_micros": [500_000],
            "bid_sz_micros": [bid_sz],
            "ask_px_micros": [510_000],
            "ask_sz_micros": [20_000_000],
            "last_update_age_s": None,
        }

    gap_row = {
        "t": 4,
        "venue": "pascal",
        "best_bid_c": None,
        "best_ask_c": None,
        "bid_px_micros": None,
        "bid_sz_micros": None,
        "ask_px_micros": None,
        "ask_sz_micros": None,
        "last_update_age_s": None,
    }
    other_row = {**book_row(0, 20_000_000), "venue": "polymarket", "t": 2}
    # Deliberately out of t order and interleaved with another venue.
    rows = [
        book_row(2, 20_000_000),
        other_row,
        book_row(0, 20_000_000),
        gap_row,
        book_row(3, 19_000_000),
        book_row(1, 20_000_000),
        book_row(5, 20_000_000),
    ]
    schema = {
        "t": pl.Int32,
        "venue": pl.String,
        "best_bid_c": pl.Float32,
        "best_ask_c": pl.Float32,
        "bid_px_micros": pl.List(pl.Int64),
        "bid_sz_micros": pl.List(pl.Int64),
        "ask_px_micros": pl.List(pl.Int64),
        "ask_sz_micros": pl.List(pl.Int64),
        "last_update_age_s": pl.Int32,
    }
    frame = pl.DataFrame(rows, schema=schema, orient="row")

    aged = add_last_update_age_s(frame)
    assert aged.schema["last_update_age_s"] == pl.Int32

    by_venue_t = {
        (row["venue"], row["t"]): row["last_update_age_s"]
        for row in aged.iter_rows(named=True)
    }
    assert [by_venue_t[("pascal", t)] for t in range(6)] == [0, 1, 2, 0, None, 0]
    assert by_venue_t[("polymarket", 2)] == 0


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
    # 1 venue + aggregate pseudo-venue, 6 seconds each.
    assert grid.height == 12
    assert list(grid.columns) == list(GRID_SCHEMA.keys())
    assert grid["venue"].to_list()[-6:] == [AGGREGATE_VENUE] * 6
    rows = grid.filter(pl.col("venue") == "pascal").to_dicts()
    agg_rows = grid.filter(pl.col("venue") == AGGREGATE_VENUE).to_dicts()

    assert grid.schema["touch_spread_c"] == pl.Float32
    assert grid.schema["buy_slip_from_mid_10_c"] == pl.Float32
    assert grid.schema["n_bid_levels"] == pl.Int32
    assert grid.schema["n_ask_levels"] == pl.Int32
    assert grid.schema["last_update_age_s"] == pl.Int32
    assert grid.schema["heat_bins_bid_usd"] == pl.List(pl.Float32)
    assert grid.schema["heat_bins_ask_usd"] == pl.List(pl.Float32)
    # t=0 is before the first snapshot -> null values.
    assert rows[0]["mid_c"] is None
    assert rows[0]["touch_spread_c"] is None
    assert rows[0]["buy_slip_from_mid_10_c"] is None
    assert rows[0]["n_bid_levels"] is None
    assert rows[0]["n_ask_levels"] is None
    assert rows[0]["last_update_age_s"] is None
    assert rows[0]["bid_px_micros"] is None
    assert rows[0]["heat_bins_bid_usd"] is None
    assert rows[0]["heat_bins_ask_usd"] is None
    assert agg_rows[0]["mid_c"] is None
    assert agg_rows[0]["n_bid_levels"] is None
    assert agg_rows[0]["bid_px_micros"] is None
    assert agg_rows[0]["heat_bins_bid_usd"] is None
    assert agg_rows[0]["heat_bins_ask_usd"] is None
    assert agg_rows[0]["last_update_age_s"] is None
    # t=1 uses snapshot B (last row in second 1), forward-filled through t=3.
    assert rows[1]["mid_c"] == pytest.approx(60.5)
    assert rows[1]["touch_spread_c"] == pytest.approx(1.0)
    assert rows[1]["buy_slip_from_mid_10_c"] == pytest.approx(0.5)
    assert rows[1]["sell_slip_from_mid_10_c"] == pytest.approx(0.5)
    assert rows[1]["n_bid_levels"] == 1
    assert rows[1]["n_ask_levels"] == 1
    assert rows[1]["bid_px_micros"] == [600_000]
    # Snapshot B: bid 60c x20 shares = $12.00 in bin 60; ask 61c x20 = $12.20.
    assert len(rows[1]["heat_bins_bid_usd"]) == 101
    assert rows[1]["heat_bins_bid_usd"][60] == pytest.approx(12.0)
    assert rows[1]["heat_bins_ask_usd"][61] == pytest.approx(12.2)
    assert rows[1]["heat_bins_bid_usd"][61] == 0.0
    # Bins forward-fill unchanged with the snapshot through t=3.
    assert rows[2]["heat_bins_bid_usd"] == rows[1]["heat_bins_bid_usd"]
    assert rows[3]["heat_bins_ask_usd"] == rows[1]["heat_bins_ask_usd"]
    assert rows[2]["mid_c"] == pytest.approx(60.5)
    assert rows[3]["mid_c"] == pytest.approx(60.5)
    # t=4 uses snapshot C via ts_recv_ms fallback, also filled to t=5.
    assert rows[4]["mid_c"] == pytest.approx(70.5)
    assert rows[4]["heat_bins_bid_usd"][70] == pytest.approx(14.0)
    assert rows[4]["heat_bins_ask_usd"][71] == pytest.approx(14.2)
    assert rows[5]["heat_bins_bid_usd"] == rows[4]["heat_bins_bid_usd"]
    assert rows[5]["mid_c"] == pytest.approx(70.5)
    # Forward-filled B ages 0,1,2; changed C resets to 0, then ages again.
    assert [row["last_update_age_s"] for row in rows] == [None, 0, 1, 2, 0, 1]
    assert [row["last_update_age_s"] for row in agg_rows] == [None, 0, 1, 2, 0, 1]
    # Single venue => aggregate equals that venue's book and metrics.
    assert agg_rows[1]["bid_px_micros"] == [600_000]
    assert agg_rows[1]["heat_bins_bid_usd"] == rows[1]["heat_bins_bid_usd"]
    assert agg_rows[1]["heat_bins_ask_usd"] == rows[1]["heat_bins_ask_usd"]
    assert agg_rows[1]["mid_c"] == pytest.approx(60.5)
    assert agg_rows[4]["bid_px_micros"] == [700_000]
    assert agg_rows[4]["heat_bins_bid_usd"] == rows[4]["heat_bins_bid_usd"]


def test_build_outcome_grid_empty_book_zero_bins_forward_filled() -> None:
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
    canonical = canonical_with_time(
        [("g", "home", "pascal", 1_100, 1_101, [], [])]
    )
    window = Window(
        target_start_ms=0,
        target_end_ms=10_000,
        first_book_ms=1_100,
        last_book_ms=1_100,
        start_sec=0,
        end_sec=2,
        phases=phases,
    )
    grid = build_outcome_grid(canonical, [game], "g", "home", window)
    rows = grid.filter(pl.col("venue") == "pascal").to_dicts()
    agg_rows = grid.filter(pl.col("venue") == AGGREGATE_VENUE).to_dicts()

    # No book yet -> null bins; present-but-empty book -> zero lists.
    assert rows[0]["heat_bins_bid_usd"] is None
    assert rows[1]["bid_px_micros"] == []
    assert rows[1]["heat_bins_bid_usd"] == [0.0] * 101
    assert rows[1]["heat_bins_ask_usd"] == [0.0] * 101
    assert rows[2]["heat_bins_bid_usd"] == [0.0] * 101
    assert agg_rows[0]["heat_bins_bid_usd"] is None
    assert agg_rows[1]["heat_bins_bid_usd"] == [0.0] * 101
    assert agg_rows[1]["heat_bins_ask_usd"] == [0.0] * 101


def test_aggregate_merges_levels_sums_sizes_and_brackets_quotes() -> None:
    game = GameConfig(
        slug="g",
        match_id="1",
        home_team="Home",
        away_team="Away",
        ingest_config=Path("unused"),
        timeline=None,
        mappings=(
            InstrumentSpec("polymarket", "home", "P", "PN", "token_even"),
            InstrumentSpec("pascal", "home", "H", "H", "pair_first"),
        ),
    )
    phases = make_phases("2026-12-19T10:00:00.000Z", "2026-12-19T11:00:00.000Z")

    # polymarket: bid 50c, ask 52c. pascal: bid 49c, ask 51c.
    # Shared bid price 49c appears on both venues; shared ask price 52c too.
    poly_bids = [level(500_000, 5_000_000), level(490_000, 3_000_000)]
    poly_asks = [level(520_000, 4_000_000)]
    pascal_bids = [level(490_000, 7_000_000), level(480_000, 2_000_000)]
    pascal_asks = [level(510_000, 6_000_000), level(520_000, 1_000_000)]

    canonical = canonical_with_time(
        [
            ("g", "home", "polymarket", 1_100, 1_101, poly_bids, poly_asks),
            ("g", "home", "pascal", 1_200, 1_201, pascal_bids, pascal_asks),
        ]
    )
    window = Window(
        target_start_ms=0,
        target_end_ms=10_000,
        first_book_ms=1_100,
        last_book_ms=1_200,
        start_sec=0,
        end_sec=3,
        phases=phases,
    )

    grid = build_outcome_grid(canonical, [game], "g", "home", window)
    assert grid.height == 12  # 2 venues + aggregate over 4 seconds
    assert grid["venue"].to_list()[-4:] == [AGGREGATE_VENUE] * 4

    agg = grid.filter(pl.col("venue") == AGGREGATE_VENUE).to_dicts()
    assert agg[0]["bid_px_micros"] is None  # before any venue has data
    a = agg[1]
    assert a["bid_px_micros"] == [500_000, 490_000, 480_000]
    # 49c size is 3M (polymarket) + 7M (pascal).
    assert a["bid_sz_micros"] == [5_000_000, 10_000_000, 2_000_000]
    assert a["ask_px_micros"] == [510_000, 520_000]
    # 52c ask size is 4M (polymarket) + 1M (pascal).
    assert a["ask_sz_micros"] == [6_000_000, 5_000_000]

    venues = grid.filter(
        (pl.col("t") == 1) & (pl.col("venue") != AGGREGATE_VENUE)
    ).to_dicts()
    assert a["best_bid_c"] == pytest.approx(50.0)
    assert a["best_ask_c"] == pytest.approx(51.0)
    # Aggregate best bid is the max venue bid; best ask is the min venue ask.
    assert a["best_bid_c"] == max(v["best_bid_c"] for v in venues)
    assert a["best_ask_c"] == min(v["best_ask_c"] for v in venues)
    assert a["mid_c"] == pytest.approx(50.5)
    # Merged distinct prices: 3 bid levels, 2 ask levels.
    assert a["touch_spread_c"] == pytest.approx(1.0)
    assert a["n_bid_levels"] == 3
    assert a["n_ask_levels"] == 2
    # Merged asks hold $8.78 < $10, so the walk (and from-mid) is null.
    assert a["buy_slip_10_c"] is None
    assert a["buy_slip_from_mid_10_c"] is None
    # Aggregate bins are computed from merged levels: bin 49 holds the
    # summed 10 shares at 49c, bin 52 the summed 5 shares at 52c.
    assert len(a["heat_bins_bid_usd"]) == 101
    assert a["heat_bins_bid_usd"][50] == pytest.approx(2.5)
    assert a["heat_bins_bid_usd"][49] == pytest.approx(4.9)
    assert a["heat_bins_bid_usd"][48] == pytest.approx(0.96)
    assert a["heat_bins_ask_usd"][51] == pytest.approx(3.06)
    assert a["heat_bins_ask_usd"][52] == pytest.approx(2.6)
    # Forward-filled through t=3.
    assert agg[2]["bid_sz_micros"] == a["bid_sz_micros"]
    assert agg[2]["heat_bins_bid_usd"] == a["heat_bins_bid_usd"]
    assert agg[3]["ask_sz_micros"] == a["ask_sz_micros"]
    assert agg[3]["heat_bins_ask_usd"] == a["heat_bins_ask_usd"]
    assert [row["last_update_age_s"] for row in agg] == [None, 0, 1, 2]

    # Rebuilding from a grid that already includes aggregate skips agg rows.
    rebuilt = build_aggregate_rows(grid.filter(pl.col("venue") != AGGREGATE_VENUE))
    assert rebuilt.height == 4
    assert rebuilt.row(1, named=True)["bid_sz_micros"] == a["bid_sz_micros"]
    assert rebuilt.row(1, named=True)["heat_bins_bid_usd"] == a["heat_bins_bid_usd"]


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
    assert "all" in out
    assert "aggregate check: OK" in out
    assert not (tmp_path / "processed").exists()
