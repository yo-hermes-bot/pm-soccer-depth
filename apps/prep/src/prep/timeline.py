"""Timeline parsing: kickoff/fulltime and phase events."""

from __future__ import annotations

import json
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path


@dataclass(frozen=True)
class MatchPhases:
    kickoff_ms: int
    kickoff_iso: str
    fulltime_ms: int
    fulltime_iso: str


def parse_iso_ms(value: str) -> int:
    """Parse an ISO-8601 UTC timestamp (e.g. 2026-12-19T15:01:42.735Z) to epoch ms."""

    text = value.strip()
    if text.endswith("Z"):
        text = text[:-1] + "+00:00"
    dt = datetime.fromisoformat(text)
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return int(round(dt.timestamp() * 1000))


def load_timeline(path: Path | str) -> list[dict]:
    timeline_path = Path(path)
    try:
        with timeline_path.open("r", encoding="utf-8") as handle:
            data = json.load(handle)
    except FileNotFoundError:
        raise FileNotFoundError(f"timeline not found: {timeline_path}") from None
    except json.JSONDecodeError as exc:
        raise ValueError(f"invalid timeline JSON {timeline_path}: {exc}") from exc
    if not isinstance(data, list):
        raise ValueError(f"timeline must be a JSON list: {timeline_path}")
    return data


def match_phases_from_events(events: list[dict]) -> MatchPhases:
    """Extract kickoff (FIRST_HALF_START) and fulltime (SECOND_HALF_END)."""

    by_type: dict[str, dict] = {}
    for event in events:
        event_type = event.get("eventType")
        if isinstance(event_type, str):
            by_type.setdefault(event_type, event)

    kickoff = by_type.get("FIRST_HALF_START")
    fulltime = by_type.get("SECOND_HALF_END")
    if kickoff is None or fulltime is None:
        missing = [
            name
            for name, event in (
                ("FIRST_HALF_START", kickoff),
                ("SECOND_HALF_END", fulltime),
            )
            if event is None
        ]
        raise ValueError(f"timeline missing phase event(s): {', '.join(missing)}")

    kickoff_iso = str(kickoff.get("isoTimestampUtc") or kickoff.get("timestampUtc"))
    fulltime_iso = str(fulltime.get("isoTimestampUtc") or fulltime.get("timestampUtc"))
    return MatchPhases(
        kickoff_ms=parse_iso_ms(kickoff_iso),
        kickoff_iso=kickoff_iso,
        fulltime_ms=parse_iso_ms(fulltime_iso),
        fulltime_iso=fulltime_iso,
    )


def load_match_phases(path: Path | str) -> MatchPhases:
    return match_phases_from_events(load_timeline(path))
