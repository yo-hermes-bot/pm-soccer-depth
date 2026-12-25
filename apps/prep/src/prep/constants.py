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
CENTS_MICROS = MICROS // 100
LOW_DATA_MIN_ACTIVE_SECONDS = 300

# 1-second grid / metric constants (spec 001).
WINDOW_PRE_MIN = 30
WINDOW_POST_MIN = 30
BUCKET_MS = 1000
SLIPPAGE_SIZES_USD: tuple[int, ...] = (10, 100, 1000)
LIQ_RADIUS_C = 5
HEAT_BIN_COUNT = 101

# Aggregate pseudo-venue: merged book across all venues with data, written last.
AGGREGATE_VENUE = "all"

# Pair validation tolerance for asymmetric Yes/No mid sums (0.1 cent).
PAIR_MID_TOLERANCE_MICROS = 1_000

DEFAULT_GAMES_FILE = "games.toml"
DEFAULT_PARQUET_DIR = "data/ingested_data/parquet"
DEFAULT_TIMELINE_DIR = "data/timeline"
DEFAULT_OUT_DIR = "data/processed"
