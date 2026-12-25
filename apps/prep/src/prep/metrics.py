"""Per-snapshot order-book metrics (prices in micros, output in cents / USD)."""

from __future__ import annotations

from collections.abc import Sequence

from .constants import CENTS_MICROS, LIQ_RADIUS_C, MICROS, SLIPPAGE_SIZES_USD

Level = tuple[int, int]  # (price_micros, size_micros)

# (best_bid_c, best_ask_c, bid_px, bid_sz, ask_px, ask_sz); a None list counts as empty.
BookState = tuple[
    float | None,
    float | None,
    Sequence[int] | None,
    Sequence[int] | None,
    Sequence[int] | None,
    Sequence[int] | None,
]


def same_book_state(a: BookState, b: BookState) -> bool:
    """True when best quotes and all four level lists match (None list = empty)."""

    return a[0] == b[0] and a[1] == b[1] and all(
        tuple(left or ()) == tuple(right or ())
        for left, right in zip(a[2:], b[2:], strict=True)
    )


def last_update_ages(states: Sequence[BookState | None]) -> list[int | None]:
    """Seconds since the book last changed, per grid row in t order.

    A None state (no book) yields None and resets the run, so the next book row
    restarts at 0; an unchanged book increments the previous age.
    """

    ages: list[int | None] = []
    previous: BookState | None = None
    age = -1
    for state in states:
        if state is None:
            ages.append(None)
            previous = None
            age = -1
            continue
        if previous is not None and same_book_state(previous, state):
            age += 1
        else:
            age = 0
        ages.append(age)
        previous = state
    return ages


def average_fill_price_micros(levels: Sequence[Level], usd: int | float) -> float | None:
    """Walk levels best-first spending `usd`; return average execution price in micros.

    Returns None when the book cannot fill the full notional.
    """

    remaining = int(round(float(usd) * MICROS * MICROS))
    if remaining <= 0:
        return None
    cost = 0
    shares = 0.0
    for price, size in levels:
        if price <= 0 or size <= 0:
            continue
        notional = price * size
        take = remaining if remaining < notional else notional
        cost += take
        shares += take / price
        remaining -= take
        if remaining == 0:
            break
    if remaining > 0 or shares <= 0:
        return None
    return cost / shares


def compute_snapshot_metrics(
    bids: Sequence[Level],
    asks: Sequence[Level],
) -> dict[str, float | int | None]:
    """Compute all scalar metrics for one canonical Yes-book snapshot."""

    best_bid = bids[0][0] if bids else None
    best_ask = asks[0][0] if asks else None

    mid_micros: float | None = None
    if best_bid is not None and best_ask is not None:
        mid_micros = (best_bid + best_ask) / 2.0

    metrics: dict[str, float | int | None] = {
        "mid_c": None if mid_micros is None else mid_micros / CENTS_MICROS,
        "best_bid_c": None if best_bid is None else best_bid / CENTS_MICROS,
        "best_ask_c": None if best_ask is None else best_ask / CENTS_MICROS,
        "touch_spread_c": (
            None
            if best_bid is None or best_ask is None
            else (best_ask - best_bid) / CENTS_MICROS
        ),
        "spread_10_c": None,
        "liq_5c_usd": None,
        "n_bid_levels": sum(1 for price, size in bids if price > 0 and size > 0),
        "n_ask_levels": sum(1 for price, size in asks if price > 0 and size > 0),
    }
    for size_usd in SLIPPAGE_SIZES_USD:
        metrics[f"buy_slip_{size_usd}_c"] = None
        metrics[f"sell_slip_{size_usd}_c"] = None
        metrics[f"buy_slip_from_mid_{size_usd}_c"] = None
        metrics[f"sell_slip_from_mid_{size_usd}_c"] = None

    ask_walks: dict[int, float | None] = {}
    bid_walks: dict[int, float | None] = {}
    for size_usd in SLIPPAGE_SIZES_USD:
        ask_avg = average_fill_price_micros(asks, size_usd)
        bid_avg = average_fill_price_micros(bids, size_usd)
        ask_walks[size_usd] = ask_avg
        bid_walks[size_usd] = bid_avg

        if ask_avg is not None and best_ask is not None:
            metrics[f"buy_slip_{size_usd}_c"] = (ask_avg - best_ask) / CENTS_MICROS
        if bid_avg is not None and best_bid is not None:
            metrics[f"sell_slip_{size_usd}_c"] = (best_bid - bid_avg) / CENTS_MICROS

        # Slip from mid: |touch - mid| + relative walk (null if any input null).
        buy_slip = metrics[f"buy_slip_{size_usd}_c"]
        if mid_micros is not None and best_ask is not None and buy_slip is not None:
            metrics[f"buy_slip_from_mid_{size_usd}_c"] = (
                abs(best_ask - mid_micros) / CENTS_MICROS + buy_slip
            )
        sell_slip = metrics[f"sell_slip_{size_usd}_c"]
        if mid_micros is not None and best_bid is not None and sell_slip is not None:
            metrics[f"sell_slip_from_mid_{size_usd}_c"] = (
                abs(best_bid - mid_micros) / CENTS_MICROS + sell_slip
            )

    ask_10 = ask_walks[10]
    bid_10 = bid_walks[10]
    if ask_10 is not None and bid_10 is not None:
        metrics["spread_10_c"] = (ask_10 - bid_10) / CENTS_MICROS

    if mid_micros is not None:
        radius_micros = LIQ_RADIUS_C * CENTS_MICROS
        notional = 0
        for price, size in (*bids, *asks):
            if abs(price - mid_micros) <= radius_micros:
                notional += price * size
        metrics["liq_5c_usd"] = notional / (MICROS * MICROS)

    return metrics


def split_levels(levels: Sequence[dict | tuple | list]) -> tuple[list[int], list[int]]:
    """Convert polars struct rows ({price, size}) into parallel micros lists."""

    prices: list[int] = []
    sizes: list[int] = []
    for level in levels:
        if isinstance(level, dict):
            prices.append(int(level["price"]))
            sizes.append(int(level["size"]))
        else:
            prices.append(int(level[0]))
            sizes.append(int(level[1]))
    return prices, sizes
