"""Placeholder tests for the prep scaffold."""

import pytest

from prep.cli import build_parser, main


def test_help_lists_commands(capsys):
    parser = build_parser()
    assert parser.prog == "prep"
    help_text = parser.format_help()
    assert "build" in help_text
    assert "inspect" in help_text


def test_main_requires_a_command():
    with pytest.raises(SystemExit) as exc:
        main([])
    assert exc.value.code == 2
