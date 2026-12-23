"""Game and ingest-config parsing for the prep pipeline."""

from __future__ import annotations

import tomllib
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from .constants import OUTCOMES


class ConfigError(ValueError):
    """Raised when a game or ingest config is missing or malformed."""


@dataclass(frozen=True)
class InstrumentSpec:
    """One outcome's canonical Yes instrument and its Yes/No rule."""

    venue: str
    outcome: str
    instrument: str
    no_instrument: str
    rule: str


@dataclass(frozen=True)
class GameConfig:
    slug: str
    match_id: str
    home_team: str
    away_team: str
    ingest_config: Path
    timeline: Path | None
    mappings: tuple[InstrumentSpec, ...]
    warnings: tuple[str, ...] = ()
    home_team_id: str | None = None
    away_team_id: str | None = None

    def team_name(self, team_id: str | int | None) -> str | None:
        if team_id is None:
            return None
        tid = str(team_id)
        if self.home_team_id is not None and tid == self.home_team_id:
            return self.home_team
        if self.away_team_id is not None and tid == self.away_team_id:
            return self.away_team
        return None


def _venue_outcomes(
    venue: str,
    instruments: list[tuple[str, str, str]],
    rules: str,
    warnings: list[str],
) -> list[InstrumentSpec]:
    """Turn a venue's (outcome, yes_instrument, no_instrument) list into specs.

    Missing outcomes are reported as warnings rather than silently disappearing.
    """

    specs = [
        InstrumentSpec(
            venue=venue,
            outcome=outcome,
            instrument=yes,
            no_instrument=no,
            rule=rules,
        )
        for outcome, yes, no in instruments
    ]
    for outcome in OUTCOMES:
        if all(spec.outcome != outcome for spec in specs):
            warnings.append(f"{venue}: {outcome} market not ingested")
    return specs


def parse_ingest_config(game_slug: str, config_path: Path) -> tuple[list[InstrumentSpec], list[str]]:
    """Parse an ingest TOML into canonical instrument specs (per venue/outcome)."""

    try:
        with config_path.open("rb") as handle:
            config = tomllib.load(handle)
    except FileNotFoundError as exc:
        raise ConfigError(f"{game_slug}: ingest config not found: {config_path}") from exc
    except tomllib.TOMLDecodeError as exc:
        raise ConfigError(f"{game_slug}: invalid ingest config {config_path}: {exc}") from exc

    ingest = config.get("ingest")
    if not isinstance(ingest, dict):
        raise ConfigError(f"{game_slug}: ingest config has no [ingest] table: {config_path}")

    specs: list[InstrumentSpec] = []
    warnings: list[str] = []

    # hyperliquid: #<outcome_id>0 is Yes, #<outcome_id>1 is No.
    hyperliquid = ingest.get("hyperliquid")
    if isinstance(hyperliquid, dict) and "outcome_ids" in hyperliquid:
        ids = hyperliquid["outcome_ids"]
        if not isinstance(ids, list) or len(ids) != len(OUTCOMES):
            warnings.append(
                f"hyperliquid: expected {len(OUTCOMES)} outcome_ids, got "
                f"{len(ids) if isinstance(ids, list) else 'non-list'}"
            )
        else:
            specs.extend(
                _venue_outcomes(
                    "hyperliquid",
                    [
                        (outcome, f"#{int(outcome_id)}0", f"#{int(outcome_id)}1")
                        for outcome, outcome_id in zip(OUTCOMES, ids)
                    ],
                    "coin_suffix_0",
                    warnings,
                )
            )
    else:
        warnings.append("hyperliquid: not in ingest config")

    # polymarket: tokens come in Yes/No pairs; even index is Yes.
    polymarket = ingest.get("polymarket")
    if isinstance(polymarket, dict) and "tokens" in polymarket:
        tokens = polymarket["tokens"]
        if not isinstance(tokens, list) or len(tokens) % 2 != 0 or len(tokens) != 2 * len(OUTCOMES):
            warnings.append(
                f"polymarket: expected {2 * len(OUTCOMES)} tokens (Yes/No pairs), got "
                f"{len(tokens) if isinstance(tokens, list) else 'non-list'}"
            )
        else:
            specs.extend(
                _venue_outcomes(
                    "polymarket",
                    [
                        (outcome, str(tokens[index * 2]), str(tokens[index * 2 + 1]))
                        for index, outcome in enumerate(OUTCOMES)
                    ],
                    "token_even",
                    warnings,
                )
            )
    else:
        warnings.append("polymarket: not in ingest config")

    # pascal: one symbol per outcome; row pairs (Yes, No) share seq.
    pascal = ingest.get("pascal")
    if isinstance(pascal, dict) and "symbols" in pascal:
        symbols = pascal["symbols"]
        if not isinstance(symbols, list) or len(symbols) != len(OUTCOMES):
            warnings.append(
                f"pascal: expected {len(OUTCOMES)} symbols, got "
                f"{len(symbols) if isinstance(symbols, list) else 'non-list'}"
            )
        else:
            specs.extend(
                _venue_outcomes(
                    "pascal",
                    [(outcome, str(symbol), str(symbol)) for outcome, symbol in zip(OUTCOMES, symbols)],
                    "pair_first",
                    warnings,
                )
            )
    else:
        warnings.append("pascal: not in ingest config")

    # pred: child market id per outcome; row pairs (Yes, No) share seq.
    pred = ingest.get("pred")
    if isinstance(pred, dict) and "markets" in pred:
        markets = pred["markets"]
        if not isinstance(markets, list) or len(markets) != len(OUTCOMES):
            warnings.append(
                f"pred: expected {len(OUTCOMES)} markets, got "
                f"{len(markets) if isinstance(markets, list) else 'non-list'}"
            )
        else:
            instruments: list[tuple[str, str, str]] = []
            try:
                for outcome, market in zip(OUTCOMES, markets):
                    instrument = str(market["market_id"])
                    instruments.append((outcome, instrument, instrument))
            except (KeyError, TypeError) as exc:
                warnings.append(f"pred: malformed market entry: {exc}")
            else:
                specs.extend(_venue_outcomes("pred", instruments, "pair_first", warnings))
    else:
        warnings.append("pred: not in ingest config")

    # limitless: team children are home then away; no draw market is configured.
    limitless = ingest.get("limitless")
    if isinstance(limitless, dict) and "slugs" in limitless:
        slugs = limitless["slugs"]
        if not isinstance(slugs, list):
            warnings.append("limitless: slugs must be a list")
        elif len(slugs) == len(OUTCOMES):
            specs.extend(
                _venue_outcomes(
                    "limitless",
                    [(outcome, str(slug), str(slug)) for outcome, slug in zip(OUTCOMES, slugs)],
                    "pair_first",
                    warnings,
                )
            )
        elif len(slugs) == 2:
            specs.extend(
                _venue_outcomes(
                    "limitless",
                    [
                        ("home", str(slugs[0]), str(slugs[0])),
                        ("away", str(slugs[1]), str(slugs[1])),
                    ],
                    "pair_first",
                    warnings,
                )
            )
        else:
            warnings.append(f"limitless: expected 2 or 3 slugs, got {len(slugs)}")
    else:
        warnings.append("limitless: not in ingest config")

    # magicmarkets: bet_type suffix h/d/a maps to home/draw/away.
    magicmarkets = ingest.get("magicmarkets")
    if isinstance(magicmarkets, dict) and "events" in magicmarkets:
        events = magicmarkets["events"]
        if not isinstance(events, list):
            warnings.append("magicmarkets: events must be a list")
        else:
            magic_instruments: list[tuple[str, str, str]] = []
            suffix_to_outcome = {"h": "home", "d": "draw", "a": "away"}
            for event in events:
                try:
                    sport = str(event["sport"])
                    event_id = str(event["event_id"])
                    bet_type = str(event["bet_type"])
                except (KeyError, TypeError) as exc:
                    warnings.append(f"magicmarkets: malformed event entry: {exc}")
                    continue
                suffix = bet_type.rsplit(",", 1)[-1].strip().lower()
                outcome = suffix_to_outcome.get(suffix)
                if outcome is None:
                    warnings.append(f"magicmarkets: unknown bet_type outcome: {bet_type}")
                    continue
                instrument = f"{sport}:{event_id}:{bet_type}"
                magic_instruments.append((outcome, instrument, instrument))
            specs.extend(_venue_outcomes("magicmarkets", magic_instruments, "pair_first", warnings))
    else:
        warnings.append("magicmarkets: not in ingest config")

    # predictfun: market ids in home/draw/away order; row pairs share seq.
    predictfun = ingest.get("predictfun")
    if isinstance(predictfun, dict) and "market_ids" in predictfun:
        market_ids = predictfun["market_ids"]
        if not isinstance(market_ids, list) or len(market_ids) != len(OUTCOMES):
            warnings.append(
                f"predictfun: expected {len(OUTCOMES)} market_ids, got "
                f"{len(market_ids) if isinstance(market_ids, list) else 'non-list'}"
            )
        else:
            specs.extend(
                _venue_outcomes(
                    "predictfun",
                    [(outcome, str(market_id), str(market_id)) for outcome, market_id in zip(OUTCOMES, market_ids)],
                    "pair_first",
                    warnings,
                )
            )
    else:
        warnings.append("predictfun: not in ingest config")

    # sxbet: market hashes in home/draw/away order; row pairs share seq.
    sxbet = ingest.get("sxbet")
    if isinstance(sxbet, dict) and "market_hashes" in sxbet:
        market_hashes = sxbet["market_hashes"]
        if not isinstance(market_hashes, list) or len(market_hashes) != len(OUTCOMES):
            warnings.append(
                f"sxbet: expected {len(OUTCOMES)} market_hashes, got "
                f"{len(market_hashes) if isinstance(market_hashes, list) else 'non-list'}"
            )
        else:
            specs.extend(
                _venue_outcomes(
                    "sxbet",
                    [
                        (outcome, str(market_hash), str(market_hash))
                        for outcome, market_hash in zip(OUTCOMES, market_hashes)
                    ],
                    "pair_first",
                    warnings,
                )
            )
    else:
        warnings.append("sxbet: not in ingest config")

    venue_order = {
        venue: index
        for index, venue in enumerate(
            ("polymarket", "hyperliquid", "pascal", "magicmarkets", "predictfun", "sxbet", "limitless", "pred")
        )
    }
    outcome_order = {outcome: index for index, outcome in enumerate(OUTCOMES)}
    specs.sort(key=lambda spec: (venue_order.get(spec.venue, 999), outcome_order[spec.outcome]))

    return specs, warnings


def load_games(games_path: Path | str) -> list[GameConfig]:
    """Load games.toml and each referenced ingest config."""

    path = Path(games_path)
    try:
        with path.open("rb") as handle:
            data = tomllib.load(handle)
    except FileNotFoundError as exc:
        raise ConfigError(f"games file not found: {path}") from exc
    except tomllib.TOMLDecodeError as exc:
        raise ConfigError(f"invalid games file {path}: {exc}") from exc

    games_raw: Any = data.get("games")
    if not isinstance(games_raw, dict) or not games_raw:
        raise ConfigError(f"{path}: missing non-empty [games] table")

    base = path.resolve().parent
    games: list[GameConfig] = []
    for slug, raw in games_raw.items():
        if not isinstance(raw, dict):
            raise ConfigError(f"{path}: games.{slug} must be a table")
        try:
            match_id = str(raw["match_id"])
            home_team = str(raw["home_team"])
            away_team = str(raw["away_team"])
            ingest_config_raw = str(raw["ingest_config"])
        except KeyError as exc:
            raise ConfigError(f"{path}: games.{slug} missing required key {exc}") from exc

        ingest_path = (base / ingest_config_raw).resolve()
        timeline_raw = raw.get("timeline")
        timeline_path = (base / str(timeline_raw)).resolve() if timeline_raw else None
        home_team_id_raw = raw.get("home_team_id")
        away_team_id_raw = raw.get("away_team_id")
        mappings, warnings = parse_ingest_config(slug, ingest_path)
        games.append(
            GameConfig(
                slug=slug,
                match_id=match_id,
                home_team=home_team,
                away_team=away_team,
                ingest_config=ingest_path,
                timeline=timeline_path,
                mappings=tuple(mappings),
                warnings=tuple(warnings),
                home_team_id=str(home_team_id_raw) if home_team_id_raw is not None else None,
                away_team_id=str(away_team_id_raw) if away_team_id_raw is not None else None,
            )
        )
    return games
