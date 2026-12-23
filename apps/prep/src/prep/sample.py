"""Dry-run sample renderer for the 1 s grid + per-venue metrics (T3)."""

from __future__ import annotations

from collections.abc import Sequence
from datetime import datetime, timezone

import polars as pl

from .config import GameConfig
from .constants import AGGREGATE_VENUE
from .grid import Window
from .report import _format_table


def _format_ms(ms: int) -> str:
    dt = datetime.fromtimestamp(ms / 1000, tz=timezone.utc)
    return dt.strftime("%Y-%m-%dT%H:%M:%S.") + f"{dt.microsecond // 1000:03d}Z"


def _fmt_num(value: float | None, digits: int = 3) -> str:
    if value is None:
        return "-"
    return f"{value:.{digits}f}"


def _fmt_top(px: list[int] | None, sz: list[int] | None) -> str:
    if not px or not sz:
        return "-"
    return f"{px[0]}x{sz[0]}"


def _aggregate_check(sec_rows: list[dict]) -> str:
    """Verify aggregate sizes sum per price and quotes bracket the venues."""

    agg = next((row for row in sec_rows if row["venue"] == AGGREGATE_VENUE), None)
    venues = [
        row
        for row in sec_rows
        if row["venue"] != AGGREGATE_VENUE and row["bid_px_micros"] is not None
    ]
    if agg is None:
        return "aggregate check: missing aggregate row"
    if not venues:
        if agg["bid_px_micros"] is None:
            return "aggregate check: no venue data (aggregate null) OK"
        return "aggregate check: FAIL aggregate has data but no venues do"

    bids: dict[int, int] = {}
    asks: dict[int, int] = {}
    for row in venues:
        for price, size in zip(row["bid_px_micros"], row["bid_sz_micros"]):
            bids[price] = bids.get(price, 0) + size
        for price, size in zip(row["ask_px_micros"], row["ask_sz_micros"]):
            asks[price] = asks.get(price, 0) + size

    agg_bids = dict(zip(agg["bid_px_micros"] or [], agg["bid_sz_micros"] or []))
    agg_asks = dict(zip(agg["ask_px_micros"] or [], agg["ask_sz_micros"] or []))
    sizes_ok = bids == agg_bids and asks == agg_asks

    venue_bids = [row["best_bid_c"] for row in venues if row["best_bid_c"] is not None]
    venue_asks = [row["best_ask_c"] for row in venues if row["best_ask_c"] is not None]
    bracket_ok = True
    if agg["best_bid_c"] is not None and venue_bids:
        bracket_ok = bracket_ok and agg["best_bid_c"] >= max(venue_bids)
    if agg["best_ask_c"] is not None and venue_asks:
        bracket_ok = bracket_ok and agg["best_ask_c"] <= min(venue_asks)

    status = "OK" if sizes_ok and bracket_ok else "FAIL"
    return (
        f"aggregate check: {status} sizes-sum={sizes_ok} "
        f"prices={len(agg_bids) + len(agg_asks)} quote-bracket={bracket_ok} "
        f"(venues with data: {len(venues)})"
    )


def sample_times(window: Window, requested: Sequence[int] | None, count: int) -> list[int]:
    if requested:
        times = [int(value) for value in requested]
        for t in times:
            if not 0 <= t < window.n_seconds:
                raise ValueError(f"sample t={t} outside [0, {window.n_seconds - 1}]")
        return sorted(set(times))

    n_seconds = window.n_seconds
    if n_seconds <= 0:
        return []
    n = max(1, min(count, n_seconds))
    if n == 1:
        return [0]
    return sorted({round(index * (n_seconds - 1) / (n - 1)) for index in range(n)})


def render_sample(
    *,
    game: GameConfig,
    outcome: str,
    window: Window,
    grid: pl.DataFrame,
    times: Sequence[int],
) -> str:
    lines: list[str] = [
        f"prep sample - {game.slug} / {outcome} (1 s grid + per-venue metrics, writes nothing)",
        f"kickoff: {window.phases.kickoff_iso}  fulltime: {window.phases.fulltime_iso}",
        (
            f"book coverage: {_format_ms(window.first_book_ms)} .. "
            f"{_format_ms(window.last_book_ms)}"
        ),
        (
            f"window: {_format_ms(window.start_ms)} .. {_format_ms(window.end_ms)} "
            f"(t=0..{window.n_seconds - 1}, {window.n_seconds}s)"
        ),
        f"rows: {grid.height} (n_seconds x venues)",
    ]

    for t in times:
        sec_rows = grid.filter(pl.col("t") == t).to_dicts()
        lines.append("")
        lines.append(f"-- t={t}  ({window.sec_to_iso(t)})")
        table_rows: list[list[str]] = []
        for row in sec_rows:
            bid_px = row["bid_px_micros"]
            bid_sz = row["bid_sz_micros"]
            ask_px = row["ask_px_micros"]
            ask_sz = row["ask_sz_micros"]
            n_b = len(bid_px) if bid_px is not None else 0
            n_a = len(ask_px) if ask_px is not None else 0
            table_rows.append(
                [
                    row["venue"],
                    _fmt_num(row["best_bid_c"]),
                    _fmt_num(row["best_ask_c"]),
                    _fmt_num(row["mid_c"]),
                    _fmt_num(row["spread_10_c"]),
                    _fmt_num(row["buy_slip_10_c"]),
                    _fmt_num(row["buy_slip_100_c"]),
                    _fmt_num(row["buy_slip_1000_c"]),
                    _fmt_num(row["sell_slip_10_c"]),
                    _fmt_num(row["sell_slip_100_c"]),
                    _fmt_num(row["sell_slip_1000_c"]),
                    _fmt_num(row["liq_5c_usd"], 2),
                    f"{n_b}/{n_a}",
                    _fmt_top(bid_px, bid_sz),
                    _fmt_top(ask_px, ask_sz),
                ]
            )
        lines.extend(
            _format_table(
                [
                    "venue",
                    "bid",
                    "ask",
                    "mid",
                    "spr10",
                    "buy10",
                    "buy100",
                    "buy1000",
                    "sell10",
                    "sell100",
                    "sell1000",
                    "liq5c$",
                    "lvls",
                    "top bid",
                    "top ask",
                ],
                table_rows,
                aligns=["left"] + ["right"] * 14,
            )
        )
        lines.append(_aggregate_check(sec_rows))
    return "\n".join(lines)
