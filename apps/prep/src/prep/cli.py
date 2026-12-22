"""Command line entry point for the prep pipeline."""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

# apps/prep/games.toml, independent of the current working directory.
DEFAULT_GAMES = str(Path(__file__).resolve().parents[2] / "games.toml")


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
        default=DEFAULT_GAMES,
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
        default=DEFAULT_GAMES,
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
    if args.command == "inspect":
        from .canonical import load_canonical
        from .config import GamesConfig, load_games
        from .report import format_inspect

        games = load_games(args.games)
        if args.game:
            games = GamesConfig([games.get(args.game)])
        data = load_canonical(games, args.parquet)
        print(format_inspect(games, data.audit))
        return 0
    # build is wired in T5.
    parser.error(f"command {args.command!r} is not implemented yet")
    return 2


if __name__ == "__main__":
    sys.exit(main())
