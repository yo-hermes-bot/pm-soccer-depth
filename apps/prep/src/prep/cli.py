"""Command-line entry point for the prep pipeline."""

from __future__ import annotations

import argparse
import sys
from collections.abc import Sequence
from pathlib import Path

from .canonical import INSPECT_COLUMNS, canonicalize_books, load_book_frame
from .config import ConfigError, load_games
from .constants import DEFAULT_GAMES_FILE, DEFAULT_PARQUET_DIR
from .report import compute_stats, render_report


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="prep",
        description="Prepare prediction-market order-book data for the soccer depth visualizer.",
    )
    subparsers = parser.add_subparsers(dest="command", required=True, metavar="command")

    inspect_parser = subparsers.add_parser(
        "inspect",
        help="Dry-run report of canonical books; writes nothing.",
    )
    inspect_parser.add_argument(
        "--games",
        default=DEFAULT_GAMES_FILE,
        help=f"game definitions file (default: {DEFAULT_GAMES_FILE})",
    )
    inspect_parser.add_argument(
        "--parquet",
        dest="parquet_dir",
        default=DEFAULT_PARQUET_DIR,
        help=f"directory containing book_*.parquet (default: {DEFAULT_PARQUET_DIR})",
    )
    inspect_parser.add_argument(
        "--game",
        action="append",
        dest="game_slugs",
        metavar="SLUG",
        help="limit the report to a game slug (repeatable)",
    )

    # T5: populate with full build options.
    subparsers.add_parser(
        "build",
        help="Build processed parquet files and meta.json.",
    )

    return parser


def _resolve_default_path(value: str, default: str) -> Path:
    """Resolve default repo-relative paths even when cwd is apps/prep."""

    path = Path(value)
    if value != default or path.exists():
        return path
    for parent in Path(__file__).resolve().parents:
        candidate = parent / value
        if candidate.exists():
            return candidate
    return path


def _run_inspect(args: argparse.Namespace) -> int:
    games_path = _resolve_default_path(args.games, DEFAULT_GAMES_FILE)
    parquet_dir = _resolve_default_path(args.parquet_dir, DEFAULT_PARQUET_DIR)
    games = load_games(games_path)
    if args.game_slugs:
        requested = list(args.game_slugs)
        known = {game.slug for game in games}
        unknown = [slug for slug in requested if slug not in known]
        if unknown:
            print(
                f"prep inspect: unknown game slug(s): {', '.join(unknown)}; "
                f"available: {', '.join(sorted(known))}",
                file=sys.stderr,
            )
            return 1
        games = [game for game in games if game.slug in requested]

    frame, n_files = load_book_frame(parquet_dir, games, columns=INSPECT_COLUMNS)
    canonical_data = canonicalize_books(frame, games)
    stats = compute_stats(canonical_data.canonical, games)
    print(render_report(games, canonical_data, stats, n_files=n_files))
    return 0


def main(argv: Sequence[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)

    if args.command == "inspect":
        try:
            return _run_inspect(args)
        except (ConfigError, FileNotFoundError, ValueError) as exc:
            print(f"prep inspect: {exc}", file=sys.stderr)
            return 1

    # Build is wired up in T5.
    print(f"prep {args.command}: not implemented yet", file=sys.stderr)
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
