"""Dry-run report rendering for `prep inspect`."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Iterable, Sequence

import polars as pl

from .canonical import CanonicalData
from .config import GameConfig
from .constants import LOW_DATA_MIN_ACTIVE_SECONDS, OUTCOMES, VENUES, VIRTUAL_PAIR_VENUES


@dataclass(frozen=True)
class CellStats:
    rows: int = 0
    active_seconds: int = 0
    fallback_rows: int = 0

    @property
    def low_data(self) -> bool:
        return self.rows > 0 and self.active_seconds < LOW_DATA_MIN_ACTIVE_SECONDS


StatsMap = dict[tuple[str, str, str], CellStats]


def compute_stats(canonical: pl.DataFrame, games: Sequence[GameConfig]) -> StatsMap:
    """Compute canonical row counts, active seconds and fallback counts."""

    stats: StatsMap = {
        (game.slug, outcome, venue): CellStats()
        for game in games
        for outcome in OUTCOMES
        for venue in VENUES
    }
    if canonical.height == 0:
        return stats

    with_time = canonical.with_columns(
        pl.when(pl.col("ts_exchange_ms") > 0)
        .then(pl.col("ts_exchange_ms"))
        .otherwise(pl.col("ts_recv_ms"))
        .alias("_t_ms")
    )
    aggregated = with_time.group_by(["game", "outcome", "venue"]).agg(
        pl.len().alias("rows"),
        (pl.col("_t_ms") // 1000).n_unique().alias("active_seconds"),
        (pl.col("ts_exchange_ms") <= 0).sum().alias("fallback_rows"),
    )
    for row in aggregated.iter_rows(named=True):
        key = (row["game"], row["outcome"], row["venue"])
        stats[key] = CellStats(
            rows=int(row["rows"]),
            active_seconds=int(row["active_seconds"]),
            fallback_rows=int(row["fallback_rows"]),
        )
    return stats


def _format_table(
    headers: Sequence[str],
    rows: Iterable[Sequence[str]],
    aligns: Sequence[str] | None = None,
) -> list[str]:
    row_list = [[str(cell) for cell in row] for row in rows]
    widths = [len(header) for header in headers]
    for row in row_list:
        for index, cell in enumerate(row):
            widths[index] = max(widths[index], len(cell))
    if aligns is None:
        aligns = ["left"] + ["right"] * (len(headers) - 1)

    def fmt_row(row: Sequence[str]) -> str:
        cells = []
        for index, cell in enumerate(row):
            if aligns[index] == "right":
                cells.append(cell.rjust(widths[index]))
            else:
                cells.append(cell.ljust(widths[index]))
        return "  ".join(cells)

    lines = [fmt_row(headers), "  ".join("-" * width for width in widths)]
    lines.extend(fmt_row(row) for row in row_list)
    return lines


def _format_cell(cell: CellStats) -> str:
    if cell.rows == 0:
        return "-"
    text = f"{cell.rows} ({cell.active_seconds}s)"
    if cell.fallback_rows:
        text += f" [fallback {cell.fallback_rows}]"
    if cell.low_data:
        text += " [LOW DATA]"
    return text


def _short_instrument(instrument: str, limit: int = 34) -> str:
    if len(instrument) <= limit:
        return instrument
    keep = (limit - 3) // 2
    return f"{instrument[:keep]}...{instrument[-keep:]}"


def _game_warnings(game: GameConfig, stats: StatsMap) -> list[str]:
    warnings: list[str] = list(game.warnings)
    for venue in VENUES:
        low = []
        for outcome in OUTCOMES:
            cell = stats[(game.slug, outcome, venue)]
            if cell.low_data:
                low.append(f"{outcome} {cell.active_seconds}s")
        if low:
            warnings.append(
                f"{venue}: low data ({', '.join(low)}; threshold "
                f"{LOW_DATA_MIN_ACTIVE_SECONDS} active s)"
            )
    return warnings


def render_report(
    games: Sequence[GameConfig],
    canonical_data: CanonicalData,
    stats: StatsMap,
    *,
    n_files: int,
) -> str:
    lines: list[str] = [
        "prep inspect - canonical book report (dry run, writes nothing)",
        f"parquet files scanned: {n_files}",
        f"games: {', '.join(game.slug for game in games)}",
        "",
    ]

    for game in games:
        lines.append(f"== {game.slug} (match {game.match_id}: {game.home_team} vs {game.away_team}) ==")
        lines.append("")

        # Config -> instrument mapping.
        mapping_rows: list[list[str]] = []
        for venue in VENUES:
            by_outcome = {
                mapping.outcome: mapping.instrument
                for mapping in game.mappings
                if mapping.venue == venue
            }
            rules = {mapping.rule for mapping in game.mappings if mapping.venue == venue}
            if not by_outcome:
                continue
            mapping_rows.append(
                [
                    venue,
                    ",".join(sorted(rules)) or "-",
                    _short_instrument(by_outcome.get("home", "-")),
                    _short_instrument(by_outcome.get("draw", "-")),
                    _short_instrument(by_outcome.get("away", "-")),
                ]
            )
        lines.append("instrument mapping (canonical Yes instrument):")
        lines.extend(
            _format_table(
                ["venue", "rule", "home", "draw", "away"],
                mapping_rows,
                aligns=["left", "left", "left", "left", "left"],
            )
        )
        lines.append("")

        # Per outcome x venue canonical row counts.
        lines.append("canonical Yes rows (active seconds):")
        count_rows: list[list[str]] = []
        for venue in VENUES:
            if not any(mapping.venue == venue for mapping in game.mappings):
                continue
            count_rows.append(
                [
                    venue,
                    *[
                        _format_cell(stats[(game.slug, outcome, venue)])
                        for outcome in OUTCOMES
                    ],
                ]
            )
        lines.extend(
            _format_table(
                ["venue", "home", "draw", "away"],
                count_rows,
                aligns=["left", "right", "right", "right"],
            )
        )
        lines.append("")

        warnings = _game_warnings(game, stats)
        if warnings:
            lines.append("warnings:")
            lines.extend(f"  - {warning}" for warning in warnings)
        else:
            lines.append("warnings: none")
        lines.append("")

    # Pair validation summary for virtual venues.
    pair_rows: list[list[str]] = []
    for venue in VENUES:
        validation = canonical_data.pair_validations.get(venue)
        if validation is None:
            continue
        max_error = (
            "-"
            if validation.max_mid_sum_error_micros is None
            else f"{validation.max_mid_sum_error_micros / 10_000:.3f}c"
        )
        pair_rows.append(
            [
                venue,
                str(validation.raw_rows),
                str(validation.pairs),
                str(validation.unpaired),
                str(validation.seq_mismatches),
                str(validation.ts_mismatches),
                str(validation.mid_sum_anomalies),
                str(validation.mid_uncheckable),
                max_error,
            ]
        )
    lines.append("pair validation (virtual venues, arrival-order Yes/No pairs):")
    if pair_rows:
        lines.extend(
            _format_table(
                [
                    "venue",
                    "raw rows",
                    "pairs",
                    "unpaired",
                    "seq mism",
                    "ts mism",
                    "mid-sum anomalies",
                    "mid uncheckable",
                    "max mid err",
                ],
                pair_rows,
            )
        )
    else:
        lines.append("  (no virtual-pair venues selected)")
    lines.append("")

    # Direct venue mapping validation.
    direct_rows: list[list[str]] = []
    for venue in VENUES:
        validation = canonical_data.direct_validations.get(venue)
        if validation is None:
            continue
        direct_rows.append(
            [
                venue,
                f"{validation.complete_pairs}/{validation.expected_pairs}",
                str(validation.missing_instruments),
                str(validation.count_mismatches),
            ]
        )
    lines.append("direct instrument validation (Yes/No separate instruments):")
    if direct_rows:
        lines.extend(
            _format_table(
                ["venue", "complete yes/no pairs", "missing instruments", "count mismatches"],
                direct_rows,
            )
        )
    else:
        lines.append("  (no direct-instrument venues selected)")
    lines.append("")

    # sxbet fallback counts.
    sxbet_game_rows: list[list[str]] = []
    sxbet_total_rows = 0
    sxbet_total_fallback = 0
    for game in games:
        if not any(mapping.venue == "sxbet" for mapping in game.mappings):
            continue
        cells = [stats[(game.slug, outcome, "sxbet")] for outcome in OUTCOMES]
        total_rows = sum(cell.rows for cell in cells)
        total_fallback = sum(cell.fallback_rows for cell in cells)
        sxbet_total_rows += total_rows
        sxbet_total_fallback += total_fallback
        sxbet_game_rows.append(
            [
                game.slug,
                *[str(cell.fallback_rows) for cell in cells],
                f"{total_fallback}/{total_rows}",
            ]
        )
    lines.append("sxbet fallback (ts_exchange_ms == 0 -> ts_recv_ms), canonical Yes rows:")
    if sxbet_game_rows:
        lines.extend(
            _format_table(
                ["game", "home", "draw", "away", "fallback/rows"],
                sxbet_game_rows,
            )
        )
        lines.append(
            f"  total: {sxbet_total_fallback}/{sxbet_total_rows} sxbet canonical rows use "
            "the ts_recv_ms fallback"
        )
    else:
        lines.append("  (sxbet not selected)")
    lines.append("")

    if canonical_data.warnings:
        lines.append("validation warnings:")
        lines.extend(f"  - {warning}" for warning in canonical_data.warnings)
    else:
        lines.append("validation warnings: none")

    return "\n".join(lines)
