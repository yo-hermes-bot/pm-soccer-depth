import pytest

from prep import __version__
from prep.cli import main


def test_package_metadata() -> None:
    assert __version__


def test_help_lists_commands(capsys: pytest.CaptureFixture[str]) -> None:
    with pytest.raises(SystemExit) as excinfo:
        main(["--help"])

    assert excinfo.value.code == 0
    out = capsys.readouterr().out
    assert "inspect" in out
    assert "build" in out
