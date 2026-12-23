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
from .constants import (
    DEFAULT_GAMES_FILE,
    DEFAULT_OUT_DIR,
    DEFAULT_PARQUET_DIR,
    DEFAULT_TIMELINE_DIR,
    LOW_DATA_MIN_ACTIVE_SECONDS,
    OUTCOMES,
    VENUES,
)
from .grid import build_outcome_grid, compute_window, load_game_phases
from .output import (
    build_meta,
    derive_score,
    write_game,
    write_index,
)
from .report import CellStats, compute_stats, render_report
from .sample import render_sample, sample_times
from .timeline import load_timeline, match_phases_from_events
from .validate import OutcomeValidation, validate_outcome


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

    build_parser = subparsers.add_parser(
        "build",
        help="Build processed parquet files and meta.json.",
    )
    build_parser.add_argument(
        "--games",
        default=DEFAULT_GAMES_FILE,
        help=f"game definitions file (default: {DEFAULT_GAMES_FILE})",
    )
    build_parser.add_argument(
        "--parquet",
        dest="parquet_dir",
        default=DEFAULT_PARQUET_DIR,
        help=f"directory containing book_*.parquet (default: {DEFAULT_PARQUET_DIR})",
    )
    build_parser.add_argument(
        "--timeline",
        dest="timeline_dir",
        default=DEFAULT_TIMELINE_DIR,
        help=f"timeline directory fallback (default: {DEFAULT_TIMELINE_DIR})",
    )
    build_parser.add_argument(
        "--out",
        dest="out_dir",
        default=DEFAULT_OUT_DIR,
        help=f"output directory (default: {DEFAULT_OUT_DIR})",
    )
    build_parser.add_argument(
        "--game",
        action="append",
        dest="game_slugs",
        metavar="SLUG",
        help="limit the build to a game slug (repeatable)",
    )
    build_parser.add_argument(
        "--outcome",
        action="append",
        dest="outcomes",
        choices=OUTCOMES,
        help="limit the build to an outcome (repeatable; default: all)",
    )
    build_parser.add_argument(
        "--dry-run",
        action="store_true",
        help="build and validate in memory, write nothing",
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


def _resolve_output_path(value: str, default: str) -> Path:
    """Resolve a default output dir that may not exist yet from any cwd."""

    path = Path(value)
    if value != default or path.is_absolute():
        return path
    if path.exists():
        return path
    for parent in Path(__file__).resolve().parents:
        if (parent / "games.toml").exists() or (parent / "data").exists():
            return parent / value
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


def _collect_warnings(
    game,
    stats,
    canonical_data,
    reports: Sequence[OutcomeValidation],
    score_warnings: Sequence[str],
) -> list[str]:
    warnings: list[str] = list(game.warnings)
    warnings.extend(score_warnings)
    for venue in VENUES:
        if not any(mapping.venue == venue for mapping in game.mappings):
            continue
        low: list[str] = []
        for outcome in OUTCOMES:
            cell: CellStats = stats[(game.slug, outcome, venue)]
            if cell.low_data:
                low.append(f"{outcome} {cell.active_seconds}s")
        if low:
            warnings.append(
                f"{venue}: low data ({', '.join(low)}; threshold "
                f"{LOW_DATA_MIN_ACTIVE_SECONDS} active s)"
            )
    warnings.extend(canonical_data.warnings)
    for report in reports:
        for problem in report.problems:
            warnings.append(f"{report.outcome}: {problem}")
    return warnings


def _run_build(args: argparse.Namespace) -> int:
    games_path = _resolve_default_path(args.games, DEFAULT_GAMES_FILE)
    parquet_dir = _resolve_default_path(args.parquet_dir, DEFAULT_PARQUET_DIR)
    timeline_dir = _resolve_default_path(args.timeline_dir, DEFAULT_TIMELINE_DIR)
    out_dir = _resolve_output_path(args.out_dir, DEFAULT_OUT_DIR)

    games = load_games(games_path)
    if args.game_slugs:
        requested = list(args.game_slugs)
        known = {game.slug for game in games}
        unknown = [slug for slug in requested if slug not in known]
        if unknown:
            print(
                f"prep build: unknown game slug(s): {', '.join(unknown)}; "
                f"available: {', '.join(sorted(known))}",
                file=sys.stderr,
            )
            return 1
        games = [game for game in games if game.slug in requested]

    outcomes = tuple(args.outcomes) if args.outcomes else OUTCOMES
    all_ok = True
    built_entries: list[dict] = []

    for game in games:
        if game.timeline is None:
            candidate_dir = Path(timeline_dir) / game.match_id
            timeline_files = sorted(candidate_dir.glob("*.json"))
            if not timeline_files:
                raise ConfigError(
                    f"{game.slug}: no timeline JSON for match {game.match_id} under "
                    f"{candidate_dir}"
                )
            timeline_path = timeline_files[0]
        else:
            timeline_path = game.timeline

        events = load_timeline(timeline_path)
        phases = match_phases_from_events(events)
        frame, _ = load_book_frame(parquet_dir, [game], columns=FULL_BOOK_COLUMNS)
        canonical_data = canonicalize_books(frame, [game])
        canonical = canonical_data.canonical
        canonical_game = canonical.filter(pl.col("game") == game.slug)
        window = compute_window(canonical_game, phases)
        stats = compute_stats(canonical, [game])

        outcome_frames: dict[str, pl.DataFrame] = {}
        reports: list[OutcomeValidation] = []
        for outcome in outcomes:
            grid = build_outcome_grid(canonical, [game], game.slug, outcome, window)
            report = validate_outcome(
                outcome,
                grid,
                window.n_seconds,
                grid["venue"].n_unique(),
            )
            reports.append(report)
            all_ok = all_ok and report.ok
            outcome_frames[outcome] = grid

        score, score_warnings = derive_score(events, game)
        warnings = _collect_warnings(
            game, stats, canonical_data, reports, score_warnings
        )
        meta = build_meta(
            game=game,
            events=events,
            window=window,
            outcome_frames=outcome_frames,
            stats=stats,
            canonical_data=canonical_data,
            score=score,
            warnings=warnings,
        )

        print(
            f"# {game.slug}  match {meta['match_id']}  {window.n_seconds}s  "
            f"{game.home_team} {score['home']}-{score['away']} {game.away_team}"
        )
        for report in reports:
            print("  " + report.summary())
        if meta["warnings"]:
            print("  warnings:")
            for warning in meta["warnings"]:
                print(f"    - {warning}")

        if args.dry_run:
            print("  (dry run: wrote nothing)")
        else:
            paths = write_game(out_dir, game, outcome_frames, meta)
            built_entries.append(
                {
                    "slug": game.slug,
                    "match_id": meta["match_id"],
                    "home_team": game.home_team,
                    "away_team": game.away_team,
                }
            )
            print(f"  wrote {len(paths)} files under {out_dir / game.slug}")

    if not args.dry_run and built_entries:
        index_path = write_index(out_dir, built_entries)
        print(f"wrote {index_path}")
    return 0 if all_ok else 1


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

    if args.command == "build":
        try:
            return _run_build(args)
        except (ConfigError, FileNotFoundError, ValueError) as exc:
            print(f"prep build: {exc}", file=sys.stderr)
            return 1

    print(f"prep {args.command}: not implemented yet", file=sys.stderr)
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
