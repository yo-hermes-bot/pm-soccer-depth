"""Output contract: processed parquet schema, meta.json and writers (T5)."""

from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import polars as pl

from .canonical import CanonicalData
from .config import GameConfig
from .constants import (
    AGGREGATE_VENUE,
    LOW_DATA_MIN_ACTIVE_SECONDS,
    OUTCOMES,
    VENUES,
)
from .grid import (
    AGE_COLUMNS,
    HEATMAP_BIN_COLUMNS,
    LEVEL_COUNT_COLUMNS,
    METRIC_COLUMNS,
    Window,
)
from .report import CellStats, StatsMap
from .timeline import parse_iso_ms

DEPTH_COLUMNS: tuple[str, ...] = (
    "bid_px_micros",
    "bid_sz_micros",
    "ask_px_micros",
    "ask_sz_micros",
)

VENUE_LABELS: dict[str, str] = {
    "polymarket": "Polymarket",
    "hyperliquid": "Hyperliquid",
    "pascal": "Pascal",
    "magicmarkets": "MagicMarkets",
    "predictfun": "PredictFun",
    "sxbet": "SXBet",
    "limitless": "Limitless",
    "pred": "Pred",
    AGGREGATE_VENUE: "Aggregate",
}

EVENT_LABELS: dict[str, str] = {
    "GOAL": "Goal",
    "GOAL_DISALLOWED": "Goal disallowed",
    "VAR_GOAL_DISALLOWED": "VAR goal disallowed",
    "YELLOW_CARD": "Yellow card",
    "RED_CARD": "Red card",
    "FIRST_HALF_START": "Kick-off",
    "FIRST_HALF_END": "Half-time",
    "SECOND_HALF_START": "Second half",
    "SECOND_HALF_END": "Full-time",
    "LINEUP_CONFIRMED": "Lineup confirmed",
    "PLAYER_SUBSTITUTE_ON": "Substitution on",
    "PLAYER_SUBSTITUTE_OFF": "Substitution off",
}


def to_iso(ms: int) -> str:
    return (
        datetime.fromtimestamp(ms / 1000, tz=timezone.utc)
        .strftime("%Y-%m-%dT%H:%M:%S.%f")[:-3]
        + "Z"
    )


def output_schema() -> dict[str, pl.DataType]:
    """Parquet contract: t Int32, venue Int8, metrics Float32, counts/age Int32,
    depth List<Int64>, heatmap bins List<Float32>."""

    schema: dict[str, pl.DataType] = {"t": pl.Int32, "venue": pl.Int8}
    for column in METRIC_COLUMNS:
        schema[column] = pl.Float32
    for column in LEVEL_COUNT_COLUMNS:
        schema[column] = pl.Int32
    for column in AGE_COLUMNS:
        schema[column] = pl.Int32
    for column in DEPTH_COLUMNS:
        schema[column] = pl.List(pl.Int64)
    for column in HEATMAP_BIN_COLUMNS:
        schema[column] = pl.List(pl.Float32)
    return schema


def configured_venue_order(game: GameConfig) -> list[str]:
    """Canonical venue order for one game (aggregate appended last)."""

    present = {mapping.venue for mapping in game.mappings}
    return [venue for venue in VENUES if venue in present]


def _match_id_value(value: str) -> int | str:
    text = str(value)
    return int(text) if text.isdigit() else text


def derive_score(
    timeline: list[dict] | Any,
    game: GameConfig,
) -> tuple[dict[str, int], list[str]]:
    """Count goals per side, cancelling a GOAL reversed by a disallowed event."""

    events = timeline.events if hasattr(timeline, "events") else timeline
    goals: list[dict[str, Any]] = []
    warnings: list[str] = []
    for event in events:
        kind = event.get("eventType")
        team = str(event.get("teamId")) if event.get("teamId") is not None else None
        minute = event.get("minutes") or 0
        if kind == "GOAL":
            goals.append({"team": team, "minute": minute, "cancelled": False})
        elif kind in ("GOAL_DISALLOWED", "VAR_GOAL_DISALLOWED"):
            match = next(
                (
                    goal
                    for goal in reversed(goals)
                    if not goal["cancelled"]
                    and goal["team"] == team
                    and abs(int(goal["minute"]) - int(minute)) <= 2
                ),
                None,
            )
            if match is None:
                warnings.append(
                    f"timeline: disallowed goal at {minute}' has no GOAL to reconcile "
                    "(score unaffected)"
                )
            else:
                match["cancelled"] = True

    if game.home_team_id is None or game.away_team_id is None:
        warnings.append("team ids not configured; final score cannot be derived")
        return {"home": 0, "away": 0}, warnings

    score = {
        "home": sum(
            1
            for goal in goals
            if not goal["cancelled"] and goal["team"] == game.home_team_id
        ),
        "away": sum(
            1
            for goal in goals
            if not goal["cancelled"] and goal["team"] == game.away_team_id
        ),
    }
    return score, warnings


def _dedupe(items: list[str]) -> list[str]:
    seen: set[str] = set()
    out: list[str] = []
    for item in items:
        if item not in seen:
            seen.add(item)
            out.append(item)
    return out


def _active_seconds_from_frames(
    frames: dict[str, pl.DataFrame], venue: str, game_slug: str
) -> int:
    active = 0
    for frame in frames.values():
        if frame.height == 0:
            continue
        parts = frame.filter(
            (pl.col("venue") == venue)
            & (pl.col("mid_c").is_not_null() | pl.col("best_bid_c").is_not_null())
        )
        if parts.height:
            active = max(active, int(parts["t"].n_unique()))
    return active


def _phase_seconds(meta_events: list[dict[str, Any]]) -> dict[str, int | None]:
    """Phase seconds (t_sec of the phase event, or None) keyed by phase name."""

    def find(event_type: str) -> int | None:
        return next(
            (event["t_sec"] for event in meta_events if event["type"] == event_type),
            None,
        )

    return {
        "kickoff_sec": find("FIRST_HALF_START"),
        "half_time_sec": find("FIRST_HALF_END"),
        "second_half_sec": find("SECOND_HALF_START"),
        "full_time_sec": find("SECOND_HALF_END"),
    }


def _score_stretches(
    meta_events: list[dict[str, Any]],
    kickoff_sec: int | None,
    full_time_sec: int | None,
) -> list[dict[str, int]]:
    """Constant-score segments clipped to [kickoff, full_time].

    Mirrors Vue `getScoreStretches`: goals before kickoff count toward the
    first segment, goals after full time are ignored.
    """

    if kickoff_sec is None or full_time_sec is None:
        return []

    goals = sorted(
        (event for event in meta_events if event["type"] == "GOAL"),
        key=lambda event: event["t_sec"],
    )
    stretches: list[dict[str, int]] = []
    home = 0
    away = 0
    frm = kickoff_sec

    def add(to: int) -> None:
        if to <= frm or to <= kickoff_sec or frm >= full_time_sec:
            return
        start = max(frm, kickoff_sec)
        end = min(to, full_time_sec)
        if end <= start:
            return
        stretches.append(
            {"from_sec": start, "to_sec": end, "home": home, "away": away}
        )

    for goal in goals:
        if goal["t_sec"] < kickoff_sec:
            if goal["side"] == "home":
                home += 1
            elif goal["side"] == "away":
                away += 1
            continue
        if goal["t_sec"] > full_time_sec:
            break
        add(goal["t_sec"])
        if goal["side"] == "home":
            home += 1
        elif goal["side"] == "away":
            away += 1
        frm = goal["t_sec"]
    add(full_time_sec)
    return stretches


def build_meta(
    *,
    game: GameConfig,
    events: list[dict],
    window: Window,
    outcome_frames: dict[str, pl.DataFrame],
    stats: StatsMap | None,
    canonical_data: CanonicalData | None,
    score: dict[str, int],
    warnings: list[str],
) -> dict[str, Any]:
    """Assemble the per-game meta.json payload described in the spec."""

    instruments: dict[str, dict[str, str]] = {}
    for mapping in game.mappings:
        instruments.setdefault(mapping.venue, {})[mapping.outcome] = mapping.instrument

    config_warnings_by_venue: dict[str, list[str]] = {}
    for warning in game.warnings:
        if ": " in warning:
            venue, text = warning.split(": ", 1)
            config_warnings_by_venue.setdefault(venue, []).append(text)

    venue_slugs = configured_venue_order(game)
    venue_meta: list[dict[str, Any]] = []
    availability_warnings: list[str] = []
    for index, venue in enumerate([*venue_slugs, AGGREGATE_VENUE]):
        if venue == AGGREGATE_VENUE:
            venue_meta.append(
                {
                    "index": index,
                    "slug": AGGREGATE_VENUE,
                    "label": VENUE_LABELS[AGGREGATE_VENUE],
                    "low_data": False,
                    "instruments": {},
                    "outcomes_available": {outcome: True for outcome in OUTCOMES},
                    "notes": ["merged book across all venues"],
                }
            )
            continue

        outcomes_available = {
            outcome: bool(instruments.get(venue, {}).get(outcome))
            for outcome in OUTCOMES
        }
        availability_warnings.extend(
            f"{venue}: {outcome} market not ingested"
            for outcome in OUTCOMES
            if not outcomes_available[outcome]
        )

        cells: list[CellStats] = []
        if stats is not None:
            cells = [
                stats.get((game.slug, outcome, venue), CellStats()) for outcome in OUTCOMES
            ]
            active = max((cell.active_seconds for cell in cells), default=0)
        else:
            active = _active_seconds_from_frames(outcome_frames, venue, game.slug)
            cells = []
        low_data = active < LOW_DATA_MIN_ACTIVE_SECONDS

        notes: list[str] = []
        if low_data:
            notes.append(f"low data ({active} active seconds)")
        missing = [outcome for outcome in OUTCOMES if outcome not in instruments.get(venue, {})]
        if missing:
            notes.append(f"{', '.join(missing)} market not ingested")
        for text in config_warnings_by_venue.get(venue, []):
            if text not in notes and "market not ingested" not in text:
                notes.append(text)
        if cells and any(cell.fallback_rows > 0 for cell in cells):
            notes.append("ts_exchange_ms missing, using ts_recv_ms")
        if canonical_data is not None:
            pair = canonical_data.pair_validations.get(venue)
            if pair is not None:
                if pair.unpaired > 0:
                    notes.append("unpaired Yes/No rows")
                if pair.mid_sum_anomalies > 0:
                    notes.append("Yes/No pair mid != $1")
            direct = canonical_data.direct_validations.get(venue)
            if direct is not None:
                if direct.missing_instruments > 0:
                    notes.append("missing Yes/No instrument")
                if direct.count_mismatches > 0:
                    notes.append("Yes/No row count mismatch")

        venue_meta.append(
            {
                "index": index,
                "slug": venue,
                "label": VENUE_LABELS.get(venue, venue),
                "low_data": low_data,
                "instruments": instruments.get(venue, {}),
                "outcomes_available": outcomes_available,
                "notes": notes,
            }
        )

    team_names: dict[str, str] = {}
    if game.home_team_id is not None:
        team_names[game.home_team_id] = game.home_team
    if game.away_team_id is not None:
        team_names[game.away_team_id] = game.away_team

    meta_events: list[dict[str, Any]] = []
    home_score = 0
    away_score = 0
    for event in events:
        ts_iso = str(event.get("isoTimestampUtc") or event.get("timestampUtc"))
        ts_ms = parse_iso_ms(ts_iso)
        team_id_raw = event.get("teamId")
        team_id = str(team_id_raw) if team_id_raw is not None else None
        team_name = game.team_name(team_id)
        side = None
        if team_name is not None and team_id == game.home_team_id:
            side = "home"
        elif team_name is not None and team_id == game.away_team_id:
            side = "away"
        event_type = str(event.get("eventType"))
        if event_type == "GOAL":
            if side == "home":
                home_score += 1
            elif side == "away":
                away_score += 1
        player_raw = event.get("playerId")
        meta_events.append(
            {
                "ts_iso": ts_iso,
                "t_sec": ts_ms // 1000 - window.start_sec,
                "minute": event.get("minutes"),
                "period": event.get("periodId"),
                "type": event_type,
                "tag": event.get("tag"),
                "team_id": team_id,
                "team_name": team_name,
                "side": side,
                "label": EVENT_LABELS.get(event_type, event_type),
                "player_id": str(player_raw) if player_raw else None,
                "home_score": home_score,
                "away_score": away_score,
            }
        )

    phases = _phase_seconds(meta_events)
    score_stretches = _score_stretches(
        meta_events, phases["kickoff_sec"], phases["full_time_sec"]
    )

    kickoff_date = datetime.fromtimestamp(
        window.phases.kickoff_ms / 1000, tz=timezone.utc
    ).strftime("%Y-%m-%d")

    return {
        "game": game.slug,
        "match_id": _match_id_value(game.match_id),
        "home_team": game.home_team,
        "away_team": game.away_team,
        "date": kickoff_date,
        "kickoff": window.phases.kickoff_iso,
        "fulltime": window.phases.fulltime_iso,
        "window_start": to_iso(window.start_ms),
        "window_end": to_iso((window.end_sec + 1) * 1000),
        "n_seconds": window.n_seconds,
        "final_score": score,
        "phases": phases,
        "venues": venue_meta,
        "team_names": team_names,
        "events": meta_events,
        "score_stretches": score_stretches,
        "warnings": _dedupe([*warnings, *availability_warnings]),
    }


def write_game(
    out_dir: str | Path,
    game: GameConfig,
    outcome_frames: dict[str, pl.DataFrame],
    meta: dict[str, Any],
) -> list[Path]:
    """Write <out>/<game>/<outcome>.parquet (numeric venue, zstd) and meta.json."""

    game_dir = Path(out_dir) / game.slug
    game_dir.mkdir(parents=True, exist_ok=True)
    venue_index = {entry["slug"]: entry["index"] for entry in meta["venues"]}
    schema = output_schema()
    columns = list(schema)
    written: list[Path] = []

    for outcome in OUTCOMES:
        if outcome not in outcome_frames:
            continue
        frame = outcome_frames[outcome]
        out = (
            frame.with_columns(
                pl.col("venue")
                .replace_strict(venue_index, return_dtype=pl.Int8)
                .alias("venue")
            )
            .select(columns)
            .cast(schema)
            .sort(["venue", "t"])
        )
        path = game_dir / f"{outcome}.parquet"
        out.write_parquet(path, compression="zstd")
        written.append(path)

    meta_path = game_dir / "meta.json"
    meta_path.write_text(json.dumps(meta, indent=2) + "\n", encoding="utf-8")
    written.append(meta_path)
    return written


def write_index(out_dir: str | Path, games: list[dict[str, Any]]) -> Path:
    """Write data/processed/index.json for the web game selector."""

    index_path = Path(out_dir) / "index.json"
    index_path.parent.mkdir(parents=True, exist_ok=True)
    index_path.write_text(json.dumps({"games": games}, indent=2) + "\n", encoding="utf-8")
    return index_path
