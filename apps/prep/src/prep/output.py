"""Output contract: parquet schema, meta.json and file writing."""

from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path

import polars as pl

from .config import AGGREGATE, OUTCOMES, VENUES, GameConfig, GamesConfig
from .grid import Window
from .metrics import DEPTH_OUT_COLUMNS, METRIC_COLUMNS
from .timeline import Timeline, parse_iso_ms

VENUE_LABELS = {
    "polymarket": "Polymarket",
    "hyperliquid": "Hyperliquid",
    "pascal": "Pascal",
    "magicmarkets": "MagicMarkets",
    "predictfun": "PredictFun",
    "sxbet": "SXBet",
    "limitless": "Limitless",
    "pred": "Pred",
    AGGREGATE: "Aggregate",
}

EVENT_LABELS = {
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
    schema: dict[str, pl.DataType] = {"t": pl.Int32, "venue": pl.Int8}
    for column in METRIC_COLUMNS:
        schema[column] = pl.Float32
    for column in DEPTH_OUT_COLUMNS:
        schema[column] = pl.List(pl.Int64)
    return schema


def venue_order(frames: dict[str, pl.DataFrame]) -> list[str]:
    present: set[str] = set()
    for frame in frames.values():
        present.update(frame["venue"].unique().to_list())
    return [venue for venue in VENUES if venue in present]


def derive_score(timeline: Timeline, game: GameConfig) -> tuple[dict, list[str]]:
    """Goals per team, cancelling a GOAL reversed by a disallowed event."""
    goals: list[dict] = []
    warnings: list[str] = []
    for event in timeline.events:
        kind = event["eventType"]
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
                    and abs(goal["minute"] - minute) <= 2
                ),
                None,
            )
            if match is None:
                warnings.append(
                    f"timeline: disallowed goal at {minute}' has no GOAL to "
                    "reconcile (score unaffected)"
                )
            else:
                match["cancelled"] = True
    score = {
        "home": sum(
            1 for g in goals if not g["cancelled"] and g["team"] == game.home_team_id
        ),
        "away": sum(
            1 for g in goals if not g["cancelled"] and g["team"] == game.away_team_id
        ),
    }
    return score, warnings


def build_meta(
    game: GameConfig,
    timeline: Timeline,
    window: Window,
    frames: dict[str, pl.DataFrame],
    audit: pl.DataFrame,
    score: dict,
    warnings: list[str],
) -> dict:
    venues = venue_order(frames)
    instruments: dict[str, dict] = {}
    for spec in game.specs:
        instruments.setdefault(spec.venue, {})[spec.outcome] = spec.instrument

    audit_rows = {
        row["venue"]: row for row in audit.filter(pl.col("game") == game.slug).to_dicts()
    }
    from .constants import LOW_DATA_MIN_ACTIVE_SECONDS

    venue_meta = []
    for index, venue in enumerate(venues + [AGGREGATE]):
        if venue == AGGREGATE:
            venue_meta.append(
                {
                    "index": index,
                    "slug": AGGREGATE,
                    "label": VENUE_LABELS[AGGREGATE],
                    "low_data": False,
                    "instruments": {},
                    "notes": ["merged book across all venues"],
                }
            )
            continue
        rows = [r for r in audit_rows.values() if r["venue"] == venue]
        active = max((r["active_seconds"] or 0) for r in rows) if rows else 0
        low_data = active < LOW_DATA_MIN_ACTIVE_SECONDS
        notes = []
        if low_data:
            notes.append(f"low data ({active} active seconds)")
        if any((r["ts_fallback_rows"] or 0) > 0 for r in rows):
            notes.append("ts_exchange_ms missing, using ts_recv_ms")
        if any((r["unpaired"] or 0) > 0 for r in rows):
            notes.append("unpaired Yes/No rows")
        if any((r["pair_mid_bad"] or 0) > 0 for r in rows):
            notes.append("Yes/No pair mid != $1")
        missing = [o for o in OUTCOMES if o not in instruments.get(venue, {})]
        if missing:
            notes.append(f"{', '.join(missing)} market not ingested")
        venue_meta.append(
            {
                "index": index,
                "slug": venue,
                "label": VENUE_LABELS.get(venue, venue),
                "low_data": low_data,
                "instruments": instruments.get(venue, {}),
                "notes": notes,
            }
        )

    events = []
    for event in timeline.events:
        ts = parse_iso_ms(event["isoTimestampUtc"])
        team_id = event.get("teamId")
        team_name = game.team_name(team_id)
        side = None
        if team_name == game.home_team:
            side = "home"
        elif team_name == game.away_team:
            side = "away"
        events.append(
            {
                "ts_iso": event["isoTimestampUtc"],
                "t_sec": window.t_of(ts),
                "minute": event.get("minutes"),
                "period": event.get("periodId"),
                "type": event["eventType"],
                "tag": event.get("tag"),
                "team_id": str(team_id) if team_id is not None else None,
                "team_name": team_name,
                "side": side,
                "label": EVENT_LABELS.get(event["eventType"], event["eventType"]),
                "player_id": str(event["playerId"]) if event.get("playerId") else None,
            }
        )

    kickoff_date = datetime.fromtimestamp(
        timeline.kickoff_ms / 1000, tz=timezone.utc
    ).strftime("%Y-%m-%d")
    return {
        "game": game.slug,
        "match_id": game.match_id,
        "home_team": game.home_team,
        "away_team": game.away_team,
        "date": kickoff_date,
        "kickoff": to_iso(timeline.kickoff_ms),
        "fulltime": to_iso(timeline.fulltime_ms),
        "window_start": to_iso(window.start_sec * 1000),
        "window_end": to_iso((window.end_sec + 1) * 1000),
        "n_seconds": window.n_seconds,
        "final_score": score,
        "venues": venue_meta,
        "team_names": {
            game.home_team_id: game.home_team,
            game.away_team_id: game.away_team,
        },
        "events": events,
        "warnings": warnings,
    }


def write_game(
    out_dir: str | Path,
    game: GameConfig,
    window: Window,
    frames: dict[str, pl.DataFrame],
    meta: dict,
) -> list[Path]:
    game_dir = Path(out_dir) / game.slug
    game_dir.mkdir(parents=True, exist_ok=True)
    index = {v["slug"]: v["index"] for v in meta["venues"]}
    schema = output_schema()
    columns = list(schema)
    written = []
    for outcome in OUTCOMES:
        frame = frames.get(outcome)
        if frame is None:
            continue
        out = (
            frame.with_columns(pl.col("venue").replace_strict(index, return_dtype=pl.Int8))
            .select(columns)
            .cast(schema)
            .sort(["venue", "t"])
        )
        path = game_dir / f"{outcome}.parquet"
        out.write_parquet(path, compression="zstd")
        written.append(path)
    meta_path = game_dir / "meta.json"
    meta_path.write_text(json.dumps(meta, indent=2) + "\n")
    written.append(meta_path)
    return written
