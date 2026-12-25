"""Heatmap notional bins per book side (spec 008)."""

from __future__ import annotations

import math
from collections.abc import Sequence

from .constants import CENTS_MICROS, HEAT_BIN_COUNT, MICROS
from .metrics import Level


def heatmap_bins(levels: Sequence[Level]) -> list[float]:
    """Accumulate notional (price $ x shares) per 1c bin for one side.

    Bin = clamp(floor(price_c), 0, 100); levels with price/size <= 0 are
    skipped. An empty side yields an all-zero list of length 101.
    """

    bins = [0.0] * HEAT_BIN_COUNT
    for price_micros, size_micros in levels:
        if price_micros <= 0 or size_micros <= 0:
            continue
        price_c = price_micros / CENTS_MICROS
        shares = size_micros / MICROS
        price_bin = min(max(math.floor(price_c), 0), HEAT_BIN_COUNT - 1)
        bins[price_bin] += (price_c / 100.0) * shares
    return bins


def snapshot_heatmap_bins(
    bids: Sequence[Level],
    asks: Sequence[Level],
) -> tuple[list[float], list[float]]:
    """Per-side heatmap bins for one snapshot: (bid bins, ask bins)."""

    return heatmap_bins(bids), heatmap_bins(asks)
