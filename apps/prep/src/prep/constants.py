"""Shared constants and configuration values for the prep pipeline."""

from __future__ import annotations

OUTCOMES: tuple[str, ...] = ("home", "draw", "away")

# Display/report order; matches the venue palette in the spec.
VENUES: tuple[str, ...] = (
    "polymarket",
    "hyperliquid",
    "pascal",
    "magicmarkets",
    "predictfun",
    "sxbet",
    "limitless",
    "pred",
)

VIRTUAL_PAIR_VENUES: frozenset[str] = frozenset(
    {
        "pascal",
        "magicmarkets",
        "limitless",
        "pred",
        "predictfun",
        "sxbet",
    }
)

MICROS = 1_000_000
LOW_DATA_MIN_ACTIVE_SECONDS = 300

# Pair validation tolerance for asymmetric Yes/No mid sums (0.1 cent).
PAIR_MID_TOLERANCE_MICROS = 1_000

DEFAULT_GAMES_FILE = "games.toml"
DEFAULT_PARQUET_DIR = "data/ingested_data/parquet"
