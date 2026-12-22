"""Game and ingest-config loading.

The ingest config TOMLs (``data/ingest_config/<game>.toml``) list, per venue, the
instruments that were subscribed for one match.  Outcome order is positional for
most venues; MagicMarkets encodes it in the bet type.  This module turns those
files into :class:`InstrumentSpec` rows the canonicalizer can consume.
"""

from __future__ import annotations

import tomllib
from dataclasses import dataclass, field
from pathlib import Path

OUTCOMES = ("home", "draw", "away")

# Canonical venue order: used for meta.json indices and report ordering.
# Aggregate pseudo-venue is appended last.
VENUES = (
    "polymarket",
    "hyperliquid",
    "pascal",
    "magicmarkets",
    "predictfun",
    "sxbet",
    "limitless",
    "pred",
)
AGGREGATE = "all"

# Row parsing rules for the Yes/No canonicalization.
#  - single: the configured instrument is already the Yes book.
#  - pair:   Yes and No rows share (instrument, seq); the first row is Yes.
YES_SINGLE = "single"
YES_PAIR = "pair"


@dataclass(frozen=True)
class InstrumentSpec:
    venue: str
    outcome: str
    instrument: str
    yes_rule: str


@dataclass
class GameConfig:
    slug: str
    ingest_config: Path
    match_id: int
    timeline: Path
    home_team: str
    away_team: str
    home_team_id: str
    away_team_id: str
    specs: list[InstrumentSpec] = field(default_factory=list)

    def team_name(self, team_id: str | int | None) -> str | None:
        if team_id is None:
            return None
        tid = str(team_id)
        if tid == self.home_team_id:
            return self.home_team
        if tid == self.away_team_id:
            return self.away_team
        return None


@dataclass
class GamesConfig:
    games: list[GameConfig]

    def get(self, slug: str) -> GameConfig:
        for game in self.games:
            if game.slug == slug:
                return game
        raise KeyError(f"unknown game {slug!r}")

    def all_specs(self) -> list[InstrumentSpec]:
        return [spec for game in self.games for spec in game.specs]

    def instrument_index(self) -> dict[str, list[tuple[GameConfig, InstrumentSpec]]]:
        index: dict[str, list[tuple[GameConfig, InstrumentSpec]]] = {}
        for game in self.games:
            for spec in game.specs:
                index.setdefault(spec.instrument, []).append((game, spec))
        return index


def load_games(path: str | Path) -> GamesConfig:
    path = Path(path)
    with path.open("rb") as fh:
        raw = tomllib.load(fh)
    games = []
    for slug, entry in raw.get("games", {}).items():
        ingest_config = Path(entry["ingest_config"])
        game = GameConfig(
            slug=slug,
            ingest_config=ingest_config,
            match_id=int(entry["match_id"]),
            timeline=Path(entry["timeline"]),
            home_team=entry["home_team"],
            away_team=entry["away_team"],
            home_team_id=str(entry["home_team_id"]),
            away_team_id=str(entry["away_team_id"]),
        )
        game.specs = parse_ingest_config(ingest_config)
        games.append(game)
    return GamesConfig(games=games)


def _zip_outcomes(values: list, venue: str, rule: str) -> list[InstrumentSpec]:
    specs = []
    for outcome, value in zip(OUTCOMES, values):
        specs.append(InstrumentSpec(venue, outcome, str(value), rule))
    return specs


def parse_ingest_config(path: str | Path) -> list[InstrumentSpec]:
    """Parse one ingest TOML into canonical Yes-book instrument specs."""
    with Path(path).open("rb") as fh:
        cfg = tomllib.load(fh)["ingest"]

    specs: list[InstrumentSpec] = []

    if "hyperliquid" in cfg:
        # Coins are ``#<outcome_id><side>`` with side 0 = Yes, 1 = No.
        for outcome, outcome_id in zip(OUTCOMES, cfg["hyperliquid"]["outcome_ids"]):
            specs.append(
                InstrumentSpec("hyperliquid", outcome, f"#{outcome_id}0", YES_SINGLE)
            )

    if "pascal" in cfg:
        specs += _zip_outcomes(cfg["pascal"]["symbols"], "pascal", YES_PAIR)

    if "polymarket" in cfg:
        # Tokens are Yes/No pairs in outcome order: even index = Yes.
        tokens = cfg["polymarket"]["tokens"]
        specs += _zip_outcomes(tokens[0::2], "polymarket", YES_SINGLE)

    if "pred" in cfg:
        market_ids = [m["market_id"] for m in cfg["pred"]["markets"]]
        specs += _zip_outcomes(market_ids, "pred", YES_PAIR)

    if "limitless" in cfg:
        # Team children only: first slug = home, second = away, no draw book.
        slugs = cfg["limitless"]["slugs"]
        if len(slugs) > 0:
            specs.append(InstrumentSpec("limitless", "home", slugs[0], YES_PAIR))
        if len(slugs) > 1:
            specs.append(InstrumentSpec("limitless", "away", slugs[1], YES_PAIR))

    if "magicmarkets" in cfg:
        for event in cfg["magicmarkets"]["events"]:
            bet_type = event["bet_type"]
            side = bet_type.rsplit(",", 1)[-1]
            outcome = {"h": "home", "d": "draw", "a": "away"}.get(side)
            if outcome is None:
                continue
            instrument = f"{event['sport']}:{event['event_id']}:{bet_type}"
            specs.append(InstrumentSpec("magicmarkets", outcome, instrument, YES_PAIR))

    if "predictfun" in cfg:
        specs += _zip_outcomes(cfg["predictfun"]["market_ids"], "predictfun", YES_PAIR)

    if "sxbet" in cfg:
        specs += _zip_outcomes(cfg["sxbet"]["market_hashes"], "sxbet", YES_PAIR)

    if "tiprun" in cfg:
        raise NotImplementedError("tiprun ingest config parsing is not implemented")

    return specs
