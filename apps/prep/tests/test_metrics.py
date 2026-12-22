"""Unit tests for the book metrics."""

import pytest

from prep.metrics import book_metrics, walk_avg_price


def level(price, size):
    return {"price": price, "size": size}


def test_walk_avg_price_single_level():
    # $1.00 at price $0.50 buys 2 shares.
    assert walk_avg_price([level(500_000, 2_000_000)], 1) == pytest.approx(500_000)


def test_walk_avg_price_walks_levels():
    levels = [level(100_000, 10_000_000), level(90_000, 20_000_000)]
    # $1 at 0.10 + $1 at 0.09 -> harmonic-ish average.
    expected = 2e12 / (10_000_000 + 1e12 / 90_000)
    assert walk_avg_price(levels, 2) == pytest.approx(expected)


def test_walk_avg_price_not_fillable():
    assert walk_avg_price([level(500_000, 1_000_000)], 2) is None


def test_book_metrics_known_book():
    bids = [level(950_000, 1_000_000)]
    asks = [level(970_000, 2_000_000)]
    m = book_metrics(bids, asks)
    assert m["best_bid_c"] == pytest.approx(95.0)
    assert m["best_ask_c"] == pytest.approx(97.0)
    assert m["mid_c"] == pytest.approx(96.0)
    # $10 cannot be filled on either side.
    assert m["spread_10_c"] is None
    assert m["buy_slip_10_c"] is None
    assert m["sell_slip_10_c"] is None
    # (0.95 * 1 + 0.97 * 2) = 2.89
    assert m["liq_5c_usd"] == pytest.approx(2.89)


def test_book_metrics_empty_side():
    m = book_metrics([], [level(970_000, 2_000_000)])
    assert m["mid_c"] is None
    assert m["liq_5c_usd"] is None
    assert m["best_ask_c"] == pytest.approx(97.0)
