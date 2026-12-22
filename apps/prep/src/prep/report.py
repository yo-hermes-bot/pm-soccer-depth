"""Human-readable reports for the prep CLI."""

from __future__ import annotations

from datetime import datetime, timezone

import polars as pl

from .config import OUTCOMES, VENUES, YES_PAIR, GamesConfig
from .constants import LOW_DATA_MIN_ACTIVE_SECONDS


def _iso(ts_ms: int | None) -> str:
    if ts_ms is None:
        return "-"
    return datetime.fromtimestamp(ts_ms / 1000, tz=timezone.utc).strftime(
        "%m-%d %H:%M:%S"
    )


def _venue_order(venue: str) -> int:
    return VENUES.index(venue) if venue in VENUES else len(VENUES)


def game_warnings(game: GamesConfig | object, audit: pl.DataFrame) -> list[str]:
    slug = game.slug  # type: ignore[attr-defined]
    rows = audit.filter(pl.col("game") == slug).to_dicts()
    present = {(r["venue"], r["outcome"]) for r in rows}
    warnings = []
    for venue in VENUES:
        if not any(v == venue for v, _ in present):
            continue
        missing = [o for o in OUTCOMES if (venue, o) not in present]
        if missing:
            warnings.append(f"{venue}: {', '.join(missing)} market not ingested")
    low = sorted(
        {
            r["venue"]
            for r in rows
            if (r["active_seconds"] or 0) < LOW_DATA_MIN_ACTIVE_SECONDS
        }
    )
    if low:
        warnings.append(f"low data (hidden by default on the web): {', '.join(low)}")
    fallback = sorted({r["venue"] for r in rows if (r["ts_fallback_rows"] or 0) > 0})
    if fallback:
        warnings.append(
            f"ts_exchange_ms missing, using ts_recv_ms: {', '.join(fallback)}"
        )
    return warnings


def format_inspect(games: GamesConfig, audit: pl.DataFrame) -> str:
    pair_venues = {
        spec.venue for game in games.games for spec in game.specs if spec.yes_rule == YES_PAIR
    }
    lines: list[str] = []
    lines.append("canonical book report (dry run, nothing written)")
    lines.append("")
    lines.append("games in scope:")
    for game in games.games:
        lines.append(
            f"  - {game.slug}  match {game.match_id}  "
            f"{game.home_team} vs {game.away_team}"
        )
    lines.append("  - brentford-vs-newcastle: excluded (not in games.toml, no book data in scope)")
    lines.append("")

    header = (
        f"  {'venue':<13} {'outcome':<6} {'rows':>8} {'active_s':>8} "
        f"{'first':>12} {'last':>12} {'pairs':>7} {'pair_err':>8} "
        f"{'odd':>4} {'ts_fb':>7}  flags"
    )
    for game in games.games:
        lines.append(f"{game.slug}  match {game.match_id}")
        lines.append(header)
        sub = audit.filter(pl.col("game") == game.slug)
        rows = sub.to_dicts()
        rows.sort(key=lambda r: (_venue_order(r["venue"]), OUTCOMES.index(r["outcome"])))
        for row in rows:
            flags = []
            active = row["active_seconds"] or 0
            if active < LOW_DATA_MIN_ACTIVE_SECONDS:
                flags.append(f"LOW DATA ({active}s)")
            if (row["pair_mid_bad"] or 0) > 0:
                flags.append(f"pair mid != 1 ({row['pair_mid_bad']})")
            if (row["pair_mid_unknown"] or 0) > 0:
                flags.append(f"pair mid null ({row['pair_mid_unknown']})")
            if (row["unpaired"] or 0) > 0:
                flags.append(f"unpaired ({row['unpaired']})")
            if (row["ts_fallback_rows"] or 0) > 0:
                flags.append(f"ts_recv fallback ({row['ts_fallback_rows']})")
            if row["venue"] in pair_venues:
                pairs = f"{row['pairs'] or 0:>7}"
                pair_err = f"{row['pair_mid_bad'] or 0:>8}"
                unpaired = f"{row['unpaired'] or 0:>4}"
            else:
                pairs = f"{'-':>7}"
                pair_err = f"{'-':>8}"
                unpaired = f"{'-':>4}"
            lines.append(
                f"  {row['venue']:<13} {row['outcome']:<6} {row['yes_rows']:>8} "
                f"{active:>8} {_iso(row['first_t_ms']):>12} {_iso(row['last_t_ms']):>12} "
                f"{pairs} {pair_err} {unpaired} {row['ts_fallback_rows'] or 0:>7}  "
                f"{', '.join(flags)}"
            )

        warning_lines = game_warnings(game, audit)
        if warning_lines:
            lines.append("  warnings:")
            lines.extend(f"    - {w}" for w in warning_lines)
        lines.append("")

    total_rows = int(audit["yes_rows"].sum() or 0)
    lines.append(f"total canonical Yes rows: {total_rows}")
    return "\n".join(lines)


def _num(value: float | None, width: int = 7, digits: int = 3) -> str:
    if value is None:
        return f"{'-':>{width}}"
    return f"{value:>{width}.{digits}f}"


def format_samples(frame: pl.DataFrame, n: int = 10, venue: str | None = None) -> str:
    if frame.height == 0:
        return "  (no rows)"
    if venue is None:
        venue = frame["venue"].value_counts().sort("count", descending=True)["venue"][0]
    frame = frame.filter(pl.col("venue") == venue).sort("t")
    header = (
        f"  {venue}: {'t':>6} {'bid':>6} {'ask':>6} {'mid':>6} "
        f"{'spr10':>7} {'liq5c':>10} {'buy10':>7} {'sell10':>7} "
        f"{'buy100':>7} {'sell100':>7} {'buy1k':>7} {'sell1k':>7} {'nb':>4} {'na':>4}"
    )
    step = max(1, frame.height // n)
    lines = [header]
    for row in frame[::step].head(n).iter_rows(named=True):
        lines.append(
            f"  {row['t']:>6} "
            f"{_num(row['best_bid_c'], 6, 1)} {_num(row['best_ask_c'], 6, 1)} "
            f"{_num(row['mid_c'], 6, 1)} {_num(row['spread_10_c'], 7, 2)} "
            f"{_num(row['liq_5c_usd'], 10, 1)} "
            f"{_num(row['buy_slip_10_c'])} {_num(row['sell_slip_10_c'])} "
            f"{_num(row['buy_slip_100_c'])} {_num(row['sell_slip_100_c'])} "
            f"{_num(row['buy_slip_1000_c'])} {_num(row['sell_slip_1000_c'])} "
            f"{len(row['bid_px_micros'] or []):>4} {len(row['ask_px_micros'] or []):>4}"
        )
    return "\n".join(lines)
