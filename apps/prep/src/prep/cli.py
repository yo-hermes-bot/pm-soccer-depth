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
    build.add_argument(
        "--game",
        default=None,
        help="Restrict to one game slug (development aid).",
    )
    build.add_argument(
        "--outcome",
        default=None,
        choices=["home", "draw", "away"],
        help="Restrict to one outcome (development aid).",
    )
    build.add_argument(
        "--dry-run",
        action="store_true",
        help="Print sampled seconds instead of writing files.",
    )
    build.add_argument(
        "--sample",
        type=int,
        default=10,
        help="Number of sampled seconds printed by --dry-run.",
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
    if args.command == "build":
        from .config import GamesConfig, load_games
        from .pipeline import build_game
        from .report import format_samples

        games = load_games(args.games)
        if args.game:
            games = GamesConfig([games.get(args.game)])
        outcomes = (args.outcome,) if args.outcome else None
        for game in games.games:
            window, frames = build_game(
                game,
                args.parquet,
                outcomes=outcomes or ("home", "draw", "away"),
            )
            for outcome, frame in frames.items():
                if args.dry_run:
                    print(
                        f"# {game.slug} / {outcome}: {frame.height} rows, "
                        f"{window.n_seconds} seconds x {frame['venue'].n_unique()} venues"
                    )
                    print(format_samples(frame, args.sample))
                else:
                    raise NotImplementedError("writing processed data lands in T5")
        return 0
    parser.error(f"command {args.command!r} is not implemented yet")
    return 2


if __name__ == "__main__":
    sys.exit(main())
