import { LABELS, PLAYBACK_COLORS } from './constants'
import {
  formatClock,
  getPhaseTimes as getCompletePhaseTimes,
  getScoreStretches,
} from './compare'
import type {
  TimelinePhaseBand,
  TimelinePhaseMarker,
  TimelineScoreStretch,
} from './timeline'
import type { GameMeta, GameSummary, Outcome } from './types'
import { routeHref } from './urlState'
import type { TopBarGameOption } from './TopBar.vue'

export interface PartialPhaseTimes {
  firstHalfStart: number | null
  firstHalfEnd: number | null
  secondHalfStart: number | null
  secondHalfEnd: number | null
}

export interface MatchClock {
  primary: string
  period: string
}

/** Phase seconds individually, so segments still build when an event is missing. */
export function getPartialPhaseTimes(meta: GameMeta | null): PartialPhaseTimes {
  const find = (type: string): number | null => {
    const event = meta?.events.find((item) => item.type === type)
    return event ? event.t_sec : null
  }
  return {
    firstHalfStart: find('FIRST_HALF_START'),
    firstHalfEnd: find('FIRST_HALF_END'),
    secondHalfStart: find('SECOND_HALF_START'),
    secondHalfEnd: find('SECOND_HALF_END'),
  }
}

export function matchClockAt(tSec: number, phases: PartialPhaseTimes): MatchClock {
  const { firstHalfStart, firstHalfEnd, secondHalfStart, secondHalfEnd } = phases

  if (firstHalfStart === null) {
    return { primary: `${Math.floor(tSec / 60)}'`, period: '' }
  }

  if (tSec < firstHalfStart) {
    return { primary: LABELS.clockPreMatch, period: LABELS.clockPre }
  }

  if (firstHalfEnd === null || tSec < firstHalfEnd) {
    const minute = Math.max(0, Math.floor((tSec - firstHalfStart) / 60))
    return { primary: `${minute}'`, period: LABELS.clockFirstHalf }
  }

  if (secondHalfStart === null || tSec < secondHalfStart) {
    return { primary: LABELS.clockHalfTime, period: LABELS.clockHalfTimeShort }
  }

  if (secondHalfEnd === null || tSec < secondHalfEnd) {
    const minute = 45 + Math.max(0, Math.floor((tSec - secondHalfStart) / 60))
    return { primary: `${minute}'`, period: LABELS.clockSecondHalf }
  }

  return { primary: LABELS.clockFullTime, period: LABELS.clockFullTimeShort }
}

/** Match-clock text for the top bar: shared primary format, period from the partial phases. */
export function buildMatchClock(meta: GameMeta | null, sec: number): MatchClock {
  return {
    primary: formatClock(Math.round(sec), meta ? getCompletePhaseTimes(meta) : null),
    period: matchClockAt(sec, getPartialPhaseTimes(meta)).period,
  }
}

const PHASE_MARKER_DEFS = [
  { type: 'FIRST_HALF_START', short: 'KO', label: 'Kick-off' },
  { type: 'FIRST_HALF_END', short: 'HT', label: 'Half-time' },
  { type: 'SECOND_HALF_START', short: '2H', label: 'Second half' },
  { type: 'SECOND_HALF_END', short: 'FT', label: 'Full time' },
] as const

export function buildPhaseMarkers(meta: GameMeta | null): TimelinePhaseMarker[] {
  if (!meta) return []
  return PHASE_MARKER_DEFS.flatMap((def) => {
    const event = meta.events.find((item) => item.type === def.type)
    if (!event) return []
    return [
      {
        key: def.type,
        short: def.short,
        label: def.label,
        tSec: event.t_sec,
      },
    ]
  })
}

interface RawPhaseBand {
  key: string
  label: string
  from: number | null
  to: number | null
  color: string
  striped?: boolean
}

/** Phase bands over [0, lastSecond], skipping segments with missing phase events. */
export function buildPhaseBands(
  meta: GameMeta | null,
  lastSecond: number,
): TimelinePhaseBand[] {
  if (!meta || lastSecond < 0) return []
  const p = getPartialPhaseTimes(meta)
  const raw: RawPhaseBand[] = [
    { key: 'pre', label: 'Pre-match', from: 0, to: p.firstHalfStart, color: PLAYBACK_COLORS.bandPre },
    {
      key: 'first_half',
      label: 'First half',
      from: p.firstHalfStart,
      to: p.firstHalfEnd ?? p.secondHalfStart,
      color: PLAYBACK_COLORS.bandFirstHalf,
    },
    {
      key: 'half_time',
      label: 'Half-time',
      from: p.firstHalfEnd,
      to: p.secondHalfStart,
      color: PLAYBACK_COLORS.bandHalfTime,
      striped: true,
    },
    {
      key: 'second_half',
      label: 'Second half',
      from: p.secondHalfStart,
      to: p.secondHalfEnd,
      color: PLAYBACK_COLORS.bandSecondHalf,
    },
    { key: 'post', label: 'Post-match', from: p.secondHalfEnd, to: lastSecond, color: PLAYBACK_COLORS.bandPost },
  ]

  return raw.flatMap<TimelinePhaseBand>((segment) => {
    if (segment.from === null || segment.to === null || segment.to <= segment.from) return []
    return [
      {
        key: segment.key,
        label: segment.label,
        from: segment.from,
        to: segment.to,
        color: segment.color,
        striped: segment.striped,
      },
    ]
  })
}

export function buildScoreStretches(meta: GameMeta | null): TimelineScoreStretch[] {
  if (!meta) return []
  return getScoreStretches(meta).map((stretch) => ({
    key: stretch.key,
    from: stretch.from,
    to: stretch.to,
    color: stretch.color,
    textColor: stretch.textColor,
    label: stretch.label,
  }))
}

export function getGameOptions(games: readonly GameSummary[]): TopBarGameOption[] {
  return games.map((game) => ({
    value: game.slug,
    label: `${game.home_team} vs ${game.away_team}`,
  }))
}

export interface RouteHrefsInput {
  game: string | null
  outcome: Outcome
  t: number
}

export function getRouteHrefs(state: RouteHrefsInput): {
  depthHref: string
  compareHref: string
} {
  const routeState = {
    game: state.game ?? undefined,
    outcome: state.outcome,
    t: Math.round(state.t),
  }
  return {
    depthHref: routeHref('/', routeState),
    compareHref: routeHref('/compare', routeState),
  }
}
