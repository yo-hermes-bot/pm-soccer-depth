"""Command line entry point for the prep pipeline."""

from __future__ import annotations

import argparse
import sys


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="prep",
        description="Prepare prediction-market order book data for the visualizer.",
    )
    sub = parser.add_subparsers(dest="command", required=True)

    build = sub.add_parser(
        "build",
        help="Build per-game/per-outcome parquet files and meta.json.",
    )
    build.add_argument(
        "--games",
        default="games.toml",
        help="Games config (default: games.toml).",
    )
    build.add_argument(
        "--parquet",
        default="data/ingested_data/parquet",
        help="Raw ingest parquet directory.",
    )
    build.add_argument(
        "--timeline",
        default="data/timeline",
        help="Match timeline directory.",
    )
    build.add_argument(
        "--out",
        default="data/processed",
        help="Output directory.",
    )

    inspect = sub.add_parser(
        "inspect",
        help="Dry-run report of the canonical books; writes nothing.",
    )
    inspect.add_argument(
        "--games",
        default="games.toml",
        help="Games config (default: games.toml).",
    )
    inspect.add_argument(
        "--parquet",
        default="data/ingested_data/parquet",
        help="Raw ingest parquet directory.",
    )
    inspect.add_argument(
        "--timeline",
        default="data/timeline",
        help="Match timeline directory.",
    )
    inspect.add_argument(
        "--game",
        default=None,
        help="Restrict the report to one game slug.",
    )

    return parser


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    # Tasks are wired in later steps (T2/T3/T5).
    parser.error(f"command {args.command!r} is not implemented yet")
    return 2


if __name__ == "__main__":
    sys.exit(main())
