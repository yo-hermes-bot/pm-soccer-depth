"""Tests for ingest-config parsing and Yes-book canonicalization."""

from pathlib import Path

import polars as pl

from prep.canonical import canonicalize
from prep.config import YES_PAIR, YES_SINGLE, parse_ingest_config

CONFIG = Path(__file__).parent / "fixtures" / "ingest_sample.toml"


def test_parse_ingest_config_man_city():
    specs = parse_ingest_config(CONFIG)
    by_key = {(s.venue, s.outcome): s for s in specs}

    # hyperliquid: Yes coin is ``#<outcome_id>0``.
    assert by_key[("hyperliquid", "home")].instrument == "#715620"
    assert by_key[("hyperliquid", "home")].yes_rule == YES_SINGLE

    # polymarket: even token index is Yes.
    assert by_key[("polymarket", "home")].instrument == "111"
    assert by_key[("polymarket", "draw")].instrument == "113"
    assert by_key[("polymarket", "away")].instrument == "115"

    # virtual venues are Yes/No pairs.
    assert by_key[("pascal", "home")].yes_rule == YES_PAIR
    assert by_key[("magicmarkets", "draw")].instrument == "fb:evt:for,d"
    assert by_key[("predictfun", "away")].instrument == "3"
    assert by_key[("sxbet", "home")].instrument == "0xaa"
    assert by_key[("pred", "draw")].instrument == "pred-draw"

    # limitless has team children only: no draw market.
    assert ("limitless", "draw") not in by_key
    assert by_key[("limitless", "home")].instrument == "home-slug"
    assert by_key[("limitless", "away")].instrument == "away-slug"


def _raw(rows):
    return pl.DataFrame(
        rows,
        schema={
            "row_nr": pl.Int64,
            "ts_exchange_ms": pl.Int64,
            "ts_recv_ms": pl.Int64,
            "venue": pl.String,
            "instrument": pl.String,
            "seq": pl.Int64,
            "best_bid_micros": pl.Int64,
            "best_ask_micros": pl.Int64,
            "game": pl.String,
            "outcome": pl.String,
            "yes_rule": pl.String,
        },
    )


def test_canonicalize_keeps_first_row_of_each_pair():
    raw = _raw(
        {
            "row_nr": i,
            "ts_exchange_ms": t,
            "ts_recv_ms": t + 1,
            "venue": "pascal",
            "instrument": "X",
            "seq": seq,
            "best_bid_micros": bid,
            "best_ask_micros": ask,
            "game": "g",
            "outcome": "home",
            "yes_rule": YES_PAIR,
        }
        for i, (t, seq, bid, ask) in enumerate(
            [
                (1000, 1, 400_000, 410_000),  # Yes
                (1000, 1, 600_000, 590_000),  # No (discarded)
                (2000, 2, 410_000, 420_000),  # Yes
                (2000, 2, 590_000, 580_000),  # No (discarded)
                (3000, 3, 420_000, 430_000),  # unpaired
            ]
        )
    )
    data = canonicalize(raw)
    kept = data.frame.sort("row_nr")["row_nr"].to_list()
    assert kept == [0, 2, 4]
    audit = data.audit.row(0, named=True)
    assert audit["pairs"] == 2
    assert audit["unpaired"] == 1
    assert audit["pair_mid_bad"] == 0


def test_canonicalize_single_rule_keeps_every_row_and_falls_back_to_recv():
    raw = _raw(
        {
            "row_nr": i,
            "ts_exchange_ms": 0,
            "ts_recv_ms": 5000 + i,
            "venue": "sxbet",
            "instrument": "Y",
            "seq": i,
            "best_bid_micros": 500_000,
            "best_ask_micros": 510_000,
            "game": "g",
            "outcome": "home",
            "yes_rule": YES_SINGLE,
        }
        for i in range(3)
    )
    data = canonicalize(raw)
    assert data.frame.height == 3
    assert data.frame["t_ms"].to_list() == [5000, 5001, 5002]
    assert data.audit.row(0, named=True)["ts_fallback_rows"] == 3


def test_canonicalize_flags_pair_mid_mismatch():
    raw = _raw(
        {
            "row_nr": i,
            "ts_exchange_ms": 1000,
            "ts_recv_ms": 1000,
            "venue": "pascal",
            "instrument": "X",
            "seq": 1,
            "best_bid_micros": bid,
            "best_ask_micros": ask,
            "game": "g",
            "outcome": "home",
            "yes_rule": YES_PAIR,
        }
        for i, (bid, ask) in enumerate([(400_000, 410_000), (500_000, 510_000)])
    )
    audit = canonicalize(raw).audit.row(0, named=True)
    assert audit["pair_mid_bad"] == 1
