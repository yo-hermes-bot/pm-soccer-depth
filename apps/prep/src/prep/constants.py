"""Constants for the prep pipeline (mirrors the spec's key constants)."""

MICROS = 1_000_000
BUCKET_MS = 1000
WINDOW_PRE_MIN = 30
WINDOW_POST_MIN = 30
SLIPPAGE_SIZES_USD = (10, 100, 1000)
LIQ_RADIUS_C = 5
DRILL_HALF_WINDOW_MIN = 10
LOW_DATA_MIN_ACTIVE_SECONDS = 300

# A Yes/No pair must have mid_yes + mid_no == $1.00.  Allow 0.1c of noise.
PAIR_MID_TOLERANCE_MICROS = 1000
