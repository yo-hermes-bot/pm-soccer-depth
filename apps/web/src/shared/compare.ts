import type { MatchEvent, GameMeta, Outcome } from './types'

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
