import { LABELS } from '../../shared/constants'
import type { GameMeta } from '../../shared/types'

export interface PhaseTimes {
  firstHalfStart: number | null
  firstHalfEnd: number | null
  secondHalfStart: number | null
  secondHalfEnd: number | null
}

export interface MatchClock {
  primary: string
  period: string
}

export function getPhaseTimes(meta: GameMeta | null): PhaseTimes {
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

export function matchClockAt(tSec: number, phases: PhaseTimes): MatchClock {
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
