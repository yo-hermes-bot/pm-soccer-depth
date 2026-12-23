"""Golden fixture for the metric formulas.

Each case is a hand-checkable book with its expected metrics; the fixture is
plain JSON so a reviewer can recompute any value by hand.
"""

from __future__ import annotations

import json
from pathlib import Path

import pytest

from prep.metrics import compute_snapshot_metrics

FIXTURE = Path(__file__).parent / "fixtures" / "golden_books.json"
CASES = json.loads(FIXTURE.read_text())


def _levels(raw: list[dict[str, int]]) -> list[tuple[int, int]]:
    return [(level["price"], level["size"]) for level in raw]


@pytest.mark.parametrize("case", CASES, ids=[case["name"] for case in CASES])
def test_golden_book_metrics(case: dict) -> None:
    metrics = compute_snapshot_metrics(_levels(case["bids"]), _levels(case["asks"]))
    for key, expected in case["expected"].items():
        if expected is None:
            assert metrics[key] is None, f"{key}: expected null, got {metrics[key]}"
        else:
            assert metrics[key] == pytest.approx(expected), key
