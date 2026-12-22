"""Book metrics.

Prices and sizes are fixed-point micros (``$1.00 = 1_000_000``).  A level's
notional is ``price * size`` in units of 1e-12 USD, so a USD target is scaled by
``1e12`` and no floating point rounding enters the fill check.
"""

from __future__ import annotations

from typing import Iterable

import polars as pl

from .constants import LIQ_RADIUS_C, MICROS, SLIPPAGE_SIZES_USD

MICRO_UNITS_PER_USD = MICROS * MICROS  # price_micros * size_micros == 1e-12 USD


def walk_avg_price(levels: list[dict], usd: int) -> float | None:
    """Average execution price (micros) for a USD market order, or None.

    ``levels`` must be best-first: bids descending, asks ascending.
    """
    remaining = usd * MICRO_UNITS_PER_USD
    cost = 0.0
    shares = 0.0
    for level in levels:
        price = level["price"]
        size = level["size"]
        if price <= 0 or size <= 0:
            continue
        notional = price * size
        take = min(remaining, notional)
        cost += take
        shares += take / price
        remaining -= take
        if remaining == 0:
            break
    if remaining > 0:
        return None
    if shares == 0:
        return None
    return cost / shares


def _best(levels: list[dict]) -> int | None:
    return levels[0]["price"] if levels else None


def book_metrics(bids: list[dict], asks: list[dict]) -> dict:
    """Metrics for one Yes book.  Prices in cents, liquidity in USD."""
    best_bid = _best(bids)
    best_ask = _best(asks)
    mid_micros = (
        (best_bid + best_ask) / 2
        if best_bid is not None and best_ask is not None
        else None
    )
    out: dict = {
        "mid_c": mid_micros / 10_000 if mid_micros is not None else None,
        "best_bid_c": best_bid / 10_000 if best_bid is not None else None,
        "best_ask_c": best_ask / 10_000 if best_ask is not None else None,
        "spread_10_c": None,
    }

    buy_10 = walk_avg_price(asks, SLIPPAGE_SIZES_USD[0])
    sell_10 = walk_avg_price(bids, SLIPPAGE_SIZES_USD[0])
    if buy_10 is not None and sell_10 is not None:
        out["spread_10_c"] = (buy_10 - sell_10) / 10_000

    for usd in SLIPPAGE_SIZES_USD:
        buy = walk_avg_price(asks, usd)
        out[f"buy_slip_{usd}_c"] = (
            (buy - best_ask) / 10_000
            if buy is not None and best_ask is not None
            else None
        )
        sell = walk_avg_price(bids, usd)
        out[f"sell_slip_{usd}_c"] = (
            (best_bid - sell) / 10_000
            if sell is not None and best_bid is not None
            else None
        )

    if mid_micros is None:
        out["liq_5c_usd"] = None
    else:
        radius = LIQ_RADIUS_C * 10_000
        total = 0
        for level in bids:
            if abs(level["price"] - mid_micros) <= radius:
                total += level["price"] * level["size"]
        for level in asks:
            if abs(level["price"] - mid_micros) <= radius:
                total += level["price"] * level["size"]
        out["liq_5c_usd"] = total / (MICRO_UNITS_PER_USD)
    return out


METRIC_COLUMNS = (
    "mid_c",
    "best_bid_c",
    "best_ask_c",
    "spread_10_c",
    "buy_slip_10_c",
    "buy_slip_100_c",
    "buy_slip_1000_c",
    "sell_slip_10_c",
    "sell_slip_100_c",
    "sell_slip_1000_c",
    "liq_5c_usd",
)

DEPTH_OUT_COLUMNS = (
    "bid_px_micros",
    "bid_sz_micros",
    "ask_px_micros",
    "ask_sz_micros",
)


def metrics_frame(df: pl.DataFrame) -> pl.DataFrame:
    """Compute metrics + output depth columns for rows carrying ``bids``/``asks``."""
    records = df["bids"].to_list()
    asks = df["asks"].to_list()
    out: dict[str, list] = {column: [] for column in METRIC_COLUMNS + DEPTH_OUT_COLUMNS}
    for bids_row, asks_row in zip(records, asks):
        if bids_row is None or asks_row is None:
            for column in METRIC_COLUMNS:
                out[column].append(None)
            for column in DEPTH_OUT_COLUMNS:
                out[column].append(None)
            continue
        bids = sorted(bids_row, key=lambda level: level["price"], reverse=True)
        asks_sorted = sorted(asks_row, key=lambda level: level["price"])
        metrics = book_metrics(bids, asks_sorted)
        for column in METRIC_COLUMNS:
            out[column].append(metrics[column])
        out["bid_px_micros"].append([level["price"] for level in bids])
        out["bid_sz_micros"].append([level["size"] for level in bids])
        out["ask_px_micros"].append([level["price"] for level in asks_sorted])
        out["ask_sz_micros"].append([level["size"] for level in asks_sorted])
    return pl.DataFrame(out)


def metric_schema() -> dict[str, pl.DataType]:
    schema: dict[str, pl.DataType] = {column: pl.Float32 for column in METRIC_COLUMNS}
    for column in DEPTH_OUT_COLUMNS:
        schema[column] = pl.List(pl.Int64)
    return schema


def fillable_levels(levels: Iterable[dict]) -> bool:
    return any(level["size"] > 0 for level in levels)
