import type { MatchEvent, GameMeta, Outcome } from './types'
import { COMPARE_TIMELINE_COLORS } from './constants'

export interface PhaseTimes {
  kickoff: number
  halfTime: number
  secondHalf: number
  fullTime: number
  lastSecond: number
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

export function getPhaseTimes(meta: GameMeta): PhaseTimes | null {
  const find = (type: string): number | null => {
    const event = meta.events.find((item) => item.type === type)
    return event ? event.t_sec : null
  }

  const kickoff = find('FIRST_HALF_START')
  const halfTime = find('FIRST_HALF_END')
  const secondHalf = find('SECOND_HALF_START')
  const fullTime = find('SECOND_HALF_END')
  if (kickoff == null || halfTime == null || secondHalf == null || fullTime == null) {
    return null
  }
  return { kickoff, halfTime, secondHalf, fullTime, lastSecond: meta.n_seconds - 1 }
}

function formatMinuteSeconds(delta: number): string {
  const safe = Math.max(0, Math.floor(delta))
  const minutes = Math.floor(safe / 60)
  const seconds = safe % 60
  return `${minutes}:${String(seconds).padStart(2, '0')}`
}

/** Format match seconds using claude.html clock conventions. */
export function formatClock(sec: number, phases: PhaseTimes | null): string {
  if (!phases) return formatMinuteSeconds(sec)
  const { kickoff, halfTime, secondHalf, fullTime } = phases
  if (sec < kickoff) return `KO−${formatMinuteSeconds(kickoff - sec)}`
  if (sec <= halfTime) {
    const elapsed = sec - kickoff
    return elapsed > 2700
      ? `45+${formatMinuteSeconds(elapsed - 2700)}`
      : formatMinuteSeconds(elapsed)
  }
  if (sec < secondHalf) return `HT ${formatMinuteSeconds(sec - halfTime)}`
  if (sec <= fullTime) {
    const elapsed = sec - secondHalf
    return elapsed > 2700
      ? `90+${formatMinuteSeconds(elapsed - 2700)}`
      : formatMinuteSeconds(2700 + elapsed)
  }
  return `FT+${formatMinuteSeconds(sec - fullTime)}`
}

export function outcomeLabel(meta: GameMeta, outcome: Outcome): string {
  if (outcome === 'home') return meta.home_team
  if (outcome === 'away') return meta.away_team
  return 'Draw'
}

export function formatMid(mid: number | null | undefined): string {
  if (mid == null) return 'n/a'
  const core = mid.toFixed(1)
  return Number(core) === 0 ? '0¢' : `${core}¢`
}

export function eventTeamAbbreviation(teamName: string | null): string {
  return teamName ? teamName.slice(0, 3).toUpperCase() : ''
}

export function isMinorEvent(event: MatchEvent): boolean {
  return event.type === 'YELLOW_CARD' || event.type.includes('SUB')
}

export type EventShape = 'goal' | 'card-yellow' | 'card-red' | 'var' | 'phase' | 'other'

const PHASE_EVENT_TYPES = new Set([
  'FIRST_HALF_START',
  'FIRST_HALF_END',
  'SECOND_HALF_START',
  'SECOND_HALF_END',
])

/** Marker shape for an event list row: goal circle, card rectangle, or a plain tick. */
export function eventShape(event: MatchEvent): EventShape {
  const type = event.type
  if (/DISALLOW|CANCEL/.test(type)) return 'var'
  if (type === 'GOAL') return 'goal'
  if (/RED|SECOND_YELLOW/.test(type)) return 'card-red'
  if (type.includes('CARD')) return 'card-yellow'
  if (type.includes('VAR')) return 'var'
  if (PHASE_EVENT_TYPES.has(type) || event.tag === 'phase') return 'phase'
  return 'other'
}

/** Event label with the reference's substitution " on" suffix trimmed. */
export function eventLabel(event: MatchEvent): string {
  return event.label.replace(/\s+on$/i, '')
}

/** Whether an event belongs in the visible match window and minor toggle. */
export function isEventShown(event: MatchEvent, includeMinor: boolean, maxSec: number): boolean {
  if (event.t_sec < 0 || event.t_sec > maxSec) return false
  if (event.type.includes('_OFF')) return false
  if (!includeMinor && isMinorEvent(event)) return false
  return true
}

export interface CompareEventItem {
  event: MatchEvent
  index: number
  shape: EventShape
  label: string
  minute: number | null
  teamAbbr: string
  score: string | null
  isGoal: boolean
}

/**
 * Visible events in timeline order with marker shapes and running goal score.
 * The running score counts every goal in meta.events, in order.
 */
export function getCompareEvents(meta: GameMeta, includeMinor: boolean): CompareEventItem[] {
  const maxT = Math.max(0, meta.n_seconds - 1)
  const items: CompareEventItem[] = []
  let home = 0
  let away = 0
  meta.events.forEach((event, index) => {
    let score: string | null = null
    if (event.type === 'GOAL') {
      if (event.side === 'home') home += 1
      else if (event.side === 'away') away += 1
      score = `${home}–${away}`
    }
    if (!isEventShown(event, includeMinor, maxT)) return
    const teamName =
      event.team_name ??
      (event.side === 'home'
        ? meta.home_team
        : event.side === 'away'
          ? meta.away_team
          : null)
    items.push({
      event,
      index,
      shape: eventShape(event),
      label: eventLabel(event),
      minute: event.side ? event.minute : null,
      teamAbbr: eventTeamAbbreviation(teamName),
      score,
      isGoal: event.type === 'GOAL',
    })
  })
  return items
}

export interface ComparePhaseBand {
  key: 'pre' | 'first_half' | 'half_time' | 'second_half' | 'post'
  label: string
  from: number
  to: number
  color: string
  striped?: boolean
}

/** Match phase segments across the full match window (0..n-1). */
export function getPhaseBands(meta: GameMeta): ComparePhaseBand[] {
  const phases = getPhaseTimes(meta)
  if (!phases) return []
  const last = phases.lastSecond
  const bands: ComparePhaseBand[] = [
    {
      key: 'pre',
      label: 'Pre-match',
      from: 0,
      to: phases.kickoff,
      color: COMPARE_TIMELINE_COLORS.pre,
    },
    {
      key: 'first_half',
      label: '1st half',
      from: phases.kickoff,
      to: phases.halfTime,
      color: COMPARE_TIMELINE_COLORS.firstHalf,
    },
    {
      key: 'half_time',
      label: 'Half time',
      from: phases.halfTime,
      to: phases.secondHalf,
      color: COMPARE_TIMELINE_COLORS.halfTime,
      striped: true,
    },
    {
      key: 'second_half',
      label: '2nd half',
      from: phases.secondHalf,
      to: phases.fullTime,
      color: COMPARE_TIMELINE_COLORS.secondHalf,
    },
    {
      key: 'post',
      label: 'Post',
      from: phases.fullTime,
      to: last,
      color: COMPARE_TIMELINE_COLORS.post,
    },
  ]
  return bands.filter((band) => band.to > band.from)
}

export interface CompareScoreStretch {
  key: string
  from: number
  to: number
  home: number
  away: number
  label: string
  color: string
  textColor: string
}

/**
 * Score segments between kick-off and full time, split at each goal.
 * Running score counts goals in chronological order.
 */
export function getScoreStretches(meta: GameMeta): CompareScoreStretch[] {
  const phases = getPhaseTimes(meta)
  if (!phases) return []
  const goals = meta.events
    .filter((event) => event.type === 'GOAL')
    .slice()
    .sort((a, b) => a.t_sec - b.t_sec)
  const stretches: CompareScoreStretch[] = []
  let home = 0
  let away = 0
  let from = phases.kickoff
  let index = 0
  const add = (to: number) => {
    if (to <= from || to <= phases.kickoff || from >= phases.fullTime) return
    const start = Math.max(from, phases.kickoff)
    const end = Math.min(to, phases.fullTime)
    if (end <= start) return
    const label = `${home}–${away}`
    const isDraw = home === away
    stretches.push({
      key: `score-${index}`,
      from: start,
      to: end,
      home,
      away,
      label,
      color: isDraw
        ? COMPARE_TIMELINE_COLORS.score.draw
        : COMPARE_TIMELINE_COLORS.score.lead,
      textColor: isDraw
        ? COMPARE_TIMELINE_COLORS.score.drawText
        : COMPARE_TIMELINE_COLORS.score.leadText,
    })
    index += 1
  }
  for (const goal of goals) {
    if (goal.t_sec < phases.kickoff) {
      if (goal.side === 'home') home += 1
      else if (goal.side === 'away') away += 1
      continue
    }
    if (goal.t_sec > phases.fullTime) break
    add(goal.t_sec)
    if (goal.side === 'home') home += 1
    else if (goal.side === 'away') away += 1
    from = goal.t_sec
  }
  add(phases.fullTime)
  return stretches
}

/** Running home/away goal score at a given second (all goals in order). */
export function scoreAt(meta: GameMeta, sec: number): { home: number; away: number } {
  let home = 0
  let away = 0
  for (const event of meta.events) {
    if (event.type !== 'GOAL' || event.t_sec > sec) continue
    if (event.side === 'home') home += 1
    else if (event.side === 'away') away += 1
  }
  return { home, away }
}
