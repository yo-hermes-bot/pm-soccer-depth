import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import {
  DEFAULT_DEPTH_LOG,
  DEFAULT_DOMAIN,
  DRILL_HALF_WINDOW_MIN,
  type DepthDomain,
} from '../shared/constants'
import type { MatchEvent, Outcome, VenueMeta } from '../shared/types'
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
    playback.syncTimeToUrl()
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

  const depthDomain = ref<DepthDomain>(DEFAULT_DOMAIN)
  const depthLog = ref<boolean>(DEFAULT_DEPTH_LOG)

  function resetDepthControls(): void {
    depthDomain.value = DEFAULT_DOMAIN
    depthLog.value = DEFAULT_DEPTH_LOG
  }

  const venueOrder = ref<string[]>([])
  const hiddenVenues = ref<string[]>([])

  function defaultVenueOrder(venues: VenueMeta[]): string[] {
    return venues
      .filter((venue) => venue.slug !== 'all')
      .slice()
      .sort((a, b) => a.index - b.index)
      .map((venue) => venue.slug)
  }

  function resetVenues(): void {
    const venues = gameStore.meta?.venues ?? []
    venueOrder.value = defaultVenueOrder(venues)
    hiddenVenues.value = venues
      .filter((venue) => venue.slug !== 'all' && venue.low_data)
      .map((venue) => venue.slug)
  }

  const orderedVenues = computed<VenueMeta[]>(() => {
    const venues = (gameStore.meta?.venues ?? []).filter((venue) => venue.slug !== 'all')
    const bySlug = new Map(venues.map((venue) => [venue.slug, venue]))
    const ordered: VenueMeta[] = []
    for (const slug of venueOrder.value) {
      const venue = bySlug.get(slug)
      if (!venue) continue
      ordered.push(venue)
      bySlug.delete(slug)
    }
    const remaining = Array.from(bySlug.values()).sort((a, b) => a.index - b.index)
    return [...ordered, ...remaining]
  })

  function venueHasOutcomeData(venue: VenueMeta, outcome: Outcome): boolean {
    if (venue.slug === 'all') return true
    const instrument = venue.instruments[outcome]
    return typeof instrument === 'string' && instrument.length > 0
  }

  const unavailableSlugs = computed<string[]>(() => {
    const outcome = gameStore.outcome
    return (gameStore.meta?.venues ?? [])
      .filter((venue) => venue.slug !== 'all' && !venueHasOutcomeData(venue, outcome))
      .map((venue) => venue.slug)
  })

  function isVenueAvailable(slug: string): boolean {
    if (slug === 'all') return true
    return !unavailableSlugs.value.includes(slug)
  }

  const visibleVenues = computed<VenueMeta[]>(() =>
    orderedVenues.value.filter(
      (venue) => isVenueAvailable(venue.slug) && !hiddenVenues.value.includes(venue.slug),
    ),
  )

  function isVenueVisible(slug: string): boolean {
    if (slug === 'all') return true
    return isVenueAvailable(slug) && !hiddenVenues.value.includes(slug)
  }

  function toggleVenue(slug: string): void {
    if (slug === 'all' || !isVenueAvailable(slug)) return
    if (hiddenVenues.value.includes(slug)) {
      hiddenVenues.value = hiddenVenues.value.filter((item) => item !== slug)
      return
    }
    hiddenVenues.value = [...hiddenVenues.value, slug]
  }

  function moveVenue(fromSlug: string, toSlug: string): void {
    if (fromSlug === toSlug) return
    const slugs = orderedVenues.value.map((venue) => venue.slug)
    const fromIndex = slugs.indexOf(fromSlug)
    const toIndex = slugs.indexOf(toSlug)
    if (fromIndex < 0 || toIndex < 0) return
    slugs.splice(fromIndex, 1)
    slugs.splice(toIndex, 0, fromSlug)
    venueOrder.value = slugs
  }

  watch(
    () => gameStore.meta?.game ?? null,
    () => {
      drilledEvent.value = null
      resetVenues()
    },
    { immediate: true },
  )

  return {
    drilledEvent,
    drilledKey,
    drillRange,
    baselineRange,
    enterDrill,
    exitDrill,
    toggleDrill,
    depthDomain,
    depthLog,
    resetDepthControls,
    venueOrder,
    hiddenVenues,
    orderedVenues,
    unavailableSlugs,
    visibleVenues,
    isVenueAvailable,
    isVenueVisible,
    toggleVenue,
    moveVenue,
    resetVenues,
  }
})
