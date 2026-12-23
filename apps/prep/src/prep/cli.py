"""Command-line entry point for the prep pipeline."""

from __future__ import annotations

import argparse
import sys
from collections.abc import Sequence
from pathlib import Path

import polars as pl

from .canonical import (
    FULL_BOOK_COLUMNS,
    INSPECT_COLUMNS,
    canonicalize_books,
    load_book_frame,
)
from .config import ConfigError, load_games
from .constants import DEFAULT_GAMES_FILE, DEFAULT_PARQUET_DIR, OUTCOMES
from .grid import build_outcome_grid, compute_window, load_game_phases
from .report import compute_stats, render_report
from .sample import render_sample, sample_times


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

    sample_parser = subparsers.add_parser(
        "sample",
        help="Print sampled seconds of the 1 s grid + per-venue metrics (dry run, writes nothing).",
    )
    sample_parser.add_argument(
        "--games",
        default=DEFAULT_GAMES_FILE,
        help=f"game definitions file (default: {DEFAULT_GAMES_FILE})",
    )
    sample_parser.add_argument(
        "--parquet",
        dest="parquet_dir",
        default=DEFAULT_PARQUET_DIR,
        help=f"directory containing book_*.parquet (default: {DEFAULT_PARQUET_DIR})",
    )
    sample_parser.add_argument("--game", required=True, metavar="SLUG", help="game slug")
    sample_parser.add_argument(
        "--outcome",
        default="home",
        choices=OUTCOMES,
        help="outcome to build (default: home)",
    )
    sample_parser.add_argument(
        "--samples",
        type=int,
        default=10,
        help="number of evenly spaced seconds to print (default: 10)",
    )
    sample_parser.add_argument(
        "--t",
        dest="times",
        default=None,
        help="comma-separated relative seconds to print instead of --samples",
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


def _run_sample(args: argparse.Namespace) -> int:
    games_path = _resolve_default_path(args.games, DEFAULT_GAMES_FILE)
    parquet_dir = _resolve_default_path(args.parquet_dir, DEFAULT_PARQUET_DIR)
    games = load_games(games_path)
    game = next((g for g in games if g.slug == args.game), None)
    if game is None:
        print(
            f"prep sample: unknown game slug: {args.game}; available: "
            f"{', '.join(sorted(g.slug for g in games))}",
            file=sys.stderr,
        )
        return 1

    phases = load_game_phases(game)
    frame, _ = load_book_frame(parquet_dir, [game], columns=FULL_BOOK_COLUMNS)
    canonical_data = canonicalize_books(frame, [game])
    canonical = canonical_data.canonical
    canonical_game = canonical.filter(pl.col("game") == game.slug)
    window = compute_window(canonical_game, phases)
    grid = build_outcome_grid(canonical, [game], game.slug, args.outcome, window)

    requested: list[int] | None = None
    if args.times:
        requested = [int(part.strip()) for part in str(args.times).split(",") if part.strip()]
    times = sample_times(window, requested, args.samples)
    print(
        render_sample(
            game=game,
            outcome=args.outcome,
            window=window,
            grid=grid,
            times=times,
        )
    )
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

    if args.command == "sample":
        try:
            return _run_sample(args)
        except (ConfigError, FileNotFoundError, ValueError) as exc:
            print(f"prep sample: {exc}", file=sys.stderr)
            return 1

    # Build is wired up in T5.
    print(f"prep {args.command}: not implemented yet", file=sys.stderr)
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
