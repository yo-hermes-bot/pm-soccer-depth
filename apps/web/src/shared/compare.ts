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

export function matchTitle(meta: GameMeta): string {
  return `${meta.home_team} ${meta.final_score.home}–${meta.final_score.away} ${meta.away_team}`
}

export function outcomeLabel(meta: GameMeta, outcome: Outcome): string {
  if (outcome === 'home') return meta.home_team
  if (outcome === 'away') return meta.away_team
  return 'Draw'
}

export function formatMid(mid: number | null | undefined): string {
  return mid == null ? 'n/a' : `${mid.toFixed(1)}¢`
}

export function eventTeamAbbreviation(teamName: string | null): string {
  return teamName ? teamName.slice(0, 3).toUpperCase() : ''
}

export function isMinorEvent(event: MatchEvent): boolean {
  return event.type === 'YELLOW_CARD' || event.type.includes('SUB')
}

export interface ComparePhaseBand {
  key: 'pre' | 'first_half' | 'half_time' | 'second_half' | 'post'
  label: string
  from: number
  to: number
  color: string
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
    stretches.push({
      key: `score-${index}`,
      from: start,
      to: end,
      home,
      away,
      label,
      color:
        COMPARE_TIMELINE_COLORS.scoreStretches[index % COMPARE_TIMELINE_COLORS.scoreStretches.length],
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
