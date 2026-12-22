"""Command line entry point for the prep pipeline."""

from __future__ import annotations

import argparse
import json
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
        from .output import build_meta, derive_score, write_game
        from .pipeline import build_game
        from .report import format_samples, game_warnings
        from .timeline import load_timeline
        from .validate import validate_outcome

        games = load_games(args.games)
        if args.game:
            games = GamesConfig([games.get(args.game)])
        outcomes = (args.outcome,) if args.outcome else ("home", "draw", "away")
        all_ok = True
        built = []
        for game in games.games:
            timeline = load_timeline(game.timeline)
            window, frames, audit = build_game(
                game, args.parquet, outcomes=outcomes
            )
            score, score_warnings = derive_score(timeline, game)
            warnings = game_warnings(game, audit) + score_warnings
            reports = []
            for outcome, frame in frames.items():
                report = validate_outcome(
                    outcome,
                    frame,
                    window.n_seconds,
                    frame["venue"].n_unique(),
                )
                reports.append(report)
                all_ok = all_ok and report.ok
                warnings.extend(f"{outcome}: {p}" for p in report.problems)
            meta = build_meta(
                game, timeline, window, frames, audit, score, warnings
            )
            print(
                f"# {game.slug}  match {game.match_id}  {window.n_seconds}s  "
                f"{game.home_team} {score['home']}-{score['away']} {game.away_team}"
            )
            for report in reports:
                print("  " + report.summary())
            if args.dry_run:
                if frames:
                    first = next(iter(frames))
                    print(format_samples(frames[first], args.sample))
            else:
                paths = write_game(args.out, game, window, frames, meta)
                built.append(
                    {
                        "slug": game.slug,
                        "match_id": game.match_id,
                        "home_team": game.home_team,
                        "away_team": game.away_team,
                    }
                )
                print(f"  wrote {len(paths)} files under {args.out}/{game.slug}")
        if not args.dry_run and built:
            index_path = Path(args.out) / "index.json"
            index_path.write_text(json.dumps({"games": built}, indent=2) + "\n")
            print(f"  wrote {index_path}")
        return 0 if all_ok else 1
    parser.error(f"command {args.command!r} is not implemented yet")
    return 2


if __name__ == "__main__":
    sys.exit(main())
