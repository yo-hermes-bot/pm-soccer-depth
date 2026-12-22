"""Match timeline loading (Premier League event JSON)."""

from __future__ import annotations

import json
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path


def parse_iso_ms(value: str) -> int:
    """Parse an ISO-8601 UTC timestamp into epoch milliseconds."""
    return round(datetime.fromisoformat(value.replace("Z", "+00:00")).timestamp() * 1000)


@dataclass
class Timeline:
    kickoff_ms: int
    fulltime_ms: int
    events: list[dict]

    def phase_ms(self, event_type: str) -> int | None:
        for event in self.events:
            if event["eventType"] == event_type:
                return parse_iso_ms(event["isoTimestampUtc"])
        return None


def load_timeline(path: str | Path) -> Timeline:
    events = json.loads(Path(path).read_text())
    kickoff = next(
        (e for e in events if e["eventType"] == "FIRST_HALF_START"), None
    )
    fulltime = next((e for e in events if e["eventType"] == "SECOND_HALF_END"), None)
    if kickoff is None or fulltime is None:
        raise ValueError(f"timeline {path} is missing FIRST_HALF_START/SECOND_HALF_END")
    return Timeline(
        kickoff_ms=parse_iso_ms(kickoff["isoTimestampUtc"]),
        fulltime_ms=parse_iso_ms(fulltime["isoTimestampUtc"]),
        events=events,
    )
