"""Command-line entry point for the prep pipeline."""

from __future__ import annotations

import argparse
import sys
from collections.abc import Sequence


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="prep",
        description="Prepare prediction-market order-book data for the soccer depth visualizer.",
    )
    subparsers = parser.add_subparsers(dest="command", required=True, metavar="command")

    # T2: populate with mapping/validation dry-run options.
    subparsers.add_parser(
        "inspect",
        help="Dry-run report of canonical books; writes nothing.",
    )

    # T5: populate with full build options.
    subparsers.add_parser(
        "build",
        help="Build processed parquet files and meta.json.",
    )

    return parser


def main(argv: Sequence[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)

    # Commands are wired up in later tasks.
    print(f"prep {args.command}: not implemented yet", file=sys.stderr)
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
