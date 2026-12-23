import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import { DRILL_HALF_WINDOW_MIN } from '../shared/constants'
import type { MatchEvent } from '../shared/types'
import { useGameStore } from './game'
import { usePlaybackStore } from './playback'

export interface TimeRange {
  /** Inclusive first second. */
  start: number
  /** Exclusive end second. */
  endExclusive: number
}

export function matchEventKey(event: MatchEvent): string {
  return [
    event.ts_iso,
    event.type,
    event.t_sec,
    event.label,
    event.team_id ?? '',
    event.player_id ?? '',
  ].join('|')
}

export const useFiltersStore = defineStore('filters', () => {
  const gameStore = useGameStore()
  const playback = usePlaybackStore()

  const drilledEvent = ref<MatchEvent | null>(null)
  const drilledKey = computed(() => (drilledEvent.value ? matchEventKey(drilledEvent.value) : null))

  const drillHalfSec = DRILL_HALF_WINDOW_MIN * 60

  const drillRange = computed<TimeRange | null>(() => {
    const event = drilledEvent.value
    const nSeconds = gameStore.meta?.n_seconds ?? 0
    if (!event || nSeconds <= 0) return null
    const maxT = nSeconds - 1
    const start = Math.max(0, Math.min(maxT, event.t_sec - drillHalfSec))
    const endExclusive = Math.max(start, Math.min(nSeconds, event.t_sec + drillHalfSec + 1))
    return { start, endExclusive }
  })

  /** Baseline window: [event - 10 min, event), clipped to the data window. */
  const baselineRange = computed<TimeRange | null>(() => {
    const event = drilledEvent.value
    const nSeconds = gameStore.meta?.n_seconds ?? 0
    if (!event || nSeconds <= 0) return null
    const start = Math.max(0, Math.min(nSeconds, event.t_sec - drillHalfSec))
    const endExclusive = Math.max(start, Math.min(nSeconds, event.t_sec))
    if (endExclusive <= start) return null
    return { start, endExclusive }
  })

  function enterDrill(event: MatchEvent): void {
    const range = (() => {
      const nSeconds = gameStore.meta?.n_seconds ?? 0
      if (nSeconds <= 0) return null
      const maxT = nSeconds - 1
      const start = Math.max(0, Math.min(maxT, event.t_sec - drillHalfSec))
      const endExclusive = Math.max(start + 1, Math.min(nSeconds, event.t_sec + drillHalfSec + 1))
      return { start, endExclusive }
    })()
    if (!range) return
    drilledEvent.value = event
    playback.pause()
    playback.setViewRange(range.start, range.endExclusive - 1)
    playback.seek(event.t_sec)
  }

  function exitDrill(): void {
    if (!drilledEvent.value) return
    drilledEvent.value = null
    playback.clearViewRange()
  }

  function toggleDrill(event: MatchEvent): void {
    if (drilledKey.value === matchEventKey(event)) {
      exitDrill()
      return
    }
    enterDrill(event)
  }

  watch(
    () => gameStore.meta?.game ?? null,
    () => {
      drilledEvent.value = null
    },
  )

  return {
    drilledEvent,
    drilledKey,
    drillRange,
    baselineRange,
    enterDrill,
    exitDrill,
    toggleDrill,
  }
})
