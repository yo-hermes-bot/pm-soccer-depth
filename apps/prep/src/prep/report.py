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
        present: set[tuple[str, str]] = set()
        for row in rows:
            present.add((row["venue"], row["outcome"]))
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

        warnings = []
        for venue in VENUES:
            if not any(v == venue for v, _ in present):
                continue
            missing = [o for o in OUTCOMES if (venue, o) not in present]
            if missing:
                warnings.append(
                    f"{venue}: {', '.join(missing)} market not ingested"
                )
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
        if warnings:
            lines.append("  warnings:")
            lines.extend(f"    - {w}" for w in warnings)
        lines.append("")

    total_rows = int(audit["yes_rows"].sum() or 0)
    lines.append(f"total canonical Yes rows: {total_rows}")
    return "\n".join(lines)
