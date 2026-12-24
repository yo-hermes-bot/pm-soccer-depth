import { defineStore } from 'pinia'
import { computed, ref, shallowRef } from 'vue'
import {
  COMPARE_DEFAULT_DEPTH_RANGE,
  COMPARE_DEFAULT_DEPTH_UNIT,
  COMPARE_DEFAULT_GAME,
  COMPARE_DEFAULT_SPEED,
  COMPARE_DEFAULT_VENUE_A,
  COMPARE_DEFAULT_VENUE_B,
  COMPARE_DEFAULT_ZOOM,
  COMPARE_GAME_QUERY_PARAM,
  COMPARE_MIN_WINDOW_SPAN,
  COMPARE_OUTCOMES,
  COMPARE_START_SEC,
  type CompareDepthRange,
  type CompareDepthUnit,
} from '../shared/constants'
import { clamp, formatClock, getPhaseTimes, matchTitle, outcomeLabel } from '../shared/compare'
import { loadGameMeta, loadProcessedIndex } from '../data/gameLoader'
import { outcomeLoader } from '../data/parquetLoader'
import { getBookIndex } from '../data/bookIndex'
import type {
  GameMeta,
  GameSummary,
  MatchEvent,
  Outcome,
  OutcomeFrame,
} from '../shared/types'

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

export function resolveGameSlug(
  indexGames: GameSummary[],
  querySlug: string | null | undefined,
): string | null {
  if (querySlug && indexGames.some((game) => game.slug === querySlug)) return querySlug
  if (indexGames.some((game) => game.slug === COMPARE_DEFAULT_GAME)) {
    return COMPARE_DEFAULT_GAME
  }
  return indexGames[0]?.slug ?? null
}

export const useCompareStore = defineStore('compare', () => {
  const games = ref<GameSummary[]>([])
  const selectedSlug = ref<string | null>(null)
  const meta = ref<GameMeta | null>(null)
  const outcome = ref<Outcome>('home')
  const frames = shallowRef<Partial<Record<Outcome, OutcomeFrame>>>({})

  const loadingIndex = ref(false)
  const loadingMeta = ref(false)
  const loadingOutcomes = ref(false)
  const loadingByOutcome = ref<Record<Outcome, boolean>>({
    home: false,
    draw: false,
    away: false,
  })
  const error = ref<string | null>(null)

  const venueA = ref(COMPARE_DEFAULT_VENUE_A)
  const venueB = ref(COMPARE_DEFAULT_VENUE_B)

  const currentSec = ref(COMPARE_START_SEC)
  const playing = ref(false)
  const speed = ref<number>(COMPARE_DEFAULT_SPEED)
  const windowStart = ref(0)
  const windowEnd = ref(0)
  const zoomSec = ref<number>(COMPARE_DEFAULT_ZOOM)
  const refSec = ref<number | null>(null)
  const selectedEvent = ref<MatchEvent | null>(null)
  const minorEvents = ref(false)
  const showLadder = ref(true)
  const depthRange = ref<CompareDepthRange>(COMPARE_DEFAULT_DEPTH_RANGE)
  const depthUnit = ref<CompareDepthUnit>(COMPARE_DEFAULT_DEPTH_UNIT)
  const heatmapFullRange = ref(false)

  let gameRequest = 0
  let playbackRaf: number | null = null
  let playbackLastMs: number | null = null

  const venues = computed(() =>
    (meta.value?.venues ?? [])
      .filter((venue) => venue.slug !== 'all')
      .slice()
      .sort((a, b) => a.index - b.index),
  )

  const phases = computed(() => (meta.value ? getPhaseTimes(meta.value) : null))
  const title = computed(() => (meta.value ? matchTitle(meta.value) : ''))
  const maxSec = computed(() => Math.max(0, (meta.value?.n_seconds ?? 1) - 1))
  const clockText = computed(() => formatClock(Math.round(currentSec.value), phases.value))
  const windowLabel = computed(
    () =>
      `${formatClock(Math.round(windowStart.value), phases.value)} → ${formatClock(
        Math.round(windowEnd.value),
        phases.value,
      )}`,
  )

  const venueAIndex = computed(
    () => venues.value.find((venue) => venue.slug === venueA.value)?.index ?? null,
  )
  const venueBIndex = computed(
    () => venues.value.find((venue) => venue.slug === venueB.value)?.index ?? null,
  )

  const currentFrame = computed(() => frames.value[outcome.value] ?? null)
  const allOutcomesLoaded = computed(() =>
    COMPARE_OUTCOMES.every((item) => frames.value[item] != null),
  )

  function lookupMid(target: Outcome, venueIndex: number | null, sec: number): number | null {
    if (venueIndex == null) return null
    const frame = frames.value[target]
    if (!frame) return null
    const maxT = Math.max(0, (meta.value?.n_seconds ?? 1) - 1)
    const t = clamp(Math.round(sec), 0, maxT)
    return getBookIndex(frame).rowAt(venueIndex, t)?.mid_c ?? null
  }

  const venueMids = computed(() => {
    const sec = currentSec.value
    return venues.value.map((venue) => ({
      slug: venue.slug,
      label: venue.label,
      mid: lookupMid(outcome.value, venue.index, sec),
    }))
  })

  const outcomeMids = computed(() => {
    const sec = currentSec.value
    return COMPARE_OUTCOMES.map((item) => ({
      outcome: item,
      label: meta.value ? outcomeLabel(meta.value, item) : item,
      mid: lookupMid(item, venueAIndex.value, sec),
    }))
  })

  function ensureDefaultVenues(nextVenues: GameMeta['venues']): void {
    const real = nextVenues
      .filter((venue) => venue.slug !== 'all')
      .slice()
      .sort((a, b) => a.index - b.index)
    const has = (slug: string) => real.some((venue) => venue.slug === slug)
    if (!has(venueA.value)) {
      venueA.value = has(COMPARE_DEFAULT_VENUE_A)
        ? COMPARE_DEFAULT_VENUE_A
        : (real[0]?.slug ?? COMPARE_DEFAULT_VENUE_A)
    }
    if (!has(venueB.value) || venueB.value === venueA.value) {
      venueB.value = has(COMPARE_DEFAULT_VENUE_B) && venueB.value !== venueA.value
        ? COMPARE_DEFAULT_VENUE_B
        : (real.find((venue) => venue.slug !== venueA.value)?.slug ??
          real[1]?.slug ??
          COMPARE_DEFAULT_VENUE_B)
    }
  }

  function updateGameQuery(slug: string): void {
    if (typeof window === 'undefined') return
    const url = new URL(window.location.href)
    if (url.searchParams.get(COMPARE_GAME_QUERY_PARAM) === slug) return
    url.searchParams.set(COMPARE_GAME_QUERY_PARAM, slug)
    window.history.replaceState(
      window.history.state,
      '',
      `${url.pathname}${url.search}${url.hash}`,
    )
  }

  async function selectGame(slug: string): Promise<void> {
    if (selectedSlug.value === slug && meta.value?.game === slug) return
    updateGameQuery(slug)
    const request = ++gameRequest
    selectedSlug.value = slug
    meta.value = null
    frames.value = {}
    outcome.value = 'home'
    error.value = null
    loadingOutcomes.value = false
    loadingByOutcome.value = { home: false, draw: false, away: false }
    selectedEvent.value = null
    refSec.value = null
    windowStart.value = 0
    windowEnd.value = 0
    currentSec.value = COMPARE_START_SEC
    pause()
    playbackLastMs = null

    loadingMeta.value = true
    try {
      const nextMeta = await loadGameMeta(slug)
      if (request !== gameRequest) return
      meta.value = nextMeta
      ensureDefaultVenues(nextMeta.venues)
      const maxT = Math.max(0, nextMeta.n_seconds - 1)
      windowStart.value = 0
      windowEnd.value = maxT
      currentSec.value = clamp(COMPARE_START_SEC, 0, maxT)
    } catch (err) {
      if (request === gameRequest) error.value = errorMessage(err)
      return
    } finally {
      if (request === gameRequest) loadingMeta.value = false
    }

    if (request !== gameRequest) return
    loadingOutcomes.value = true
    await Promise.all(
      COMPARE_OUTCOMES.map(async (item) => {
        loadingByOutcome.value = { ...loadingByOutcome.value, [item]: true }
        try {
          const frame = await outcomeLoader.loadOutcome(slug, item)
          if (request !== gameRequest) return
          frames.value = { ...frames.value, [item]: frame }
        } catch (err) {
          if (request === gameRequest && error.value == null) {
            error.value = errorMessage(err)
          }
        } finally {
          if (request === gameRequest) {
            loadingByOutcome.value = { ...loadingByOutcome.value, [item]: false }
          }
        }
      }),
    )
    if (request === gameRequest) loadingOutcomes.value = false
  }

  async function load(): Promise<void> {
    if (loadingIndex.value || loadingMeta.value || meta.value != null) return
    loadingIndex.value = true
    error.value = null
    let slug: string | null = null
    try {
      const index = await loadProcessedIndex()
      games.value = index.games
      const querySlug =
        typeof window === 'undefined'
          ? null
          : new URLSearchParams(window.location.search).get(COMPARE_GAME_QUERY_PARAM)
      slug = resolveGameSlug(index.games, querySlug)
      if (!slug) throw new Error('No processed games found.')
    } catch (err) {
      error.value = errorMessage(err)
      return
    } finally {
      loadingIndex.value = false
    }
    await selectGame(slug)
  }

  function setOutcome(target: Outcome): void {
    outcome.value = target
    if (meta.value && !frames.value[target]) {
      const slug = selectedSlug.value
      const request = gameRequest
      if (!slug) return
      loadingByOutcome.value = { ...loadingByOutcome.value, [target]: true }
      void outcomeLoader
        .loadOutcome(slug, target)
        .then((frame) => {
          if (request === gameRequest) frames.value = { ...frames.value, [target]: frame }
        })
        .catch((err: unknown) => {
          if (request === gameRequest && error.value == null) error.value = errorMessage(err)
        })
        .finally(() => {
          if (request === gameRequest) {
            loadingByOutcome.value = { ...loadingByOutcome.value, [target]: false }
          }
        })
    }
  }

  function setVenue(side: 'a' | 'b', slug: string): void {
    if (side === 'a') venueA.value = slug
    else venueB.value = slug
  }

  function setSpeed(value: number): void {
    if (Number.isFinite(value) && value > 0) speed.value = value
  }

  function pause(): void {
    playing.value = false
    if (playbackRaf !== null) {
      cancelAnimationFrame(playbackRaf)
      playbackRaf = null
    }
  }

  function tick(frameMs: number): void {
    playbackRaf = null
    if (!playing.value) {
      playbackLastMs = null
      return
    }
    if (playbackLastMs !== null) {
      const dt = (frameMs - playbackLastMs) / 1000
      const next = currentSec.value + dt * speed.value
      if (next >= windowEnd.value) {
        currentSec.value = windowEnd.value
        pause()
        playbackLastMs = null
        return
      }
      currentSec.value = next
    }
    playbackLastMs = frameMs
    playbackRaf = requestAnimationFrame(tick)
  }

  function play(): void {
    if (!meta.value || windowEnd.value <= windowStart.value) return
    if (playing.value) return
    if (currentSec.value >= windowEnd.value) currentSec.value = windowStart.value
    playing.value = true
    playbackLastMs = null
    if (playbackRaf !== null) cancelAnimationFrame(playbackRaf)
    playbackRaf = requestAnimationFrame(tick)
  }

  function togglePlay(): void {
    if (playing.value) pause()
    else play()
  }

  function seek(sec: number): void {
    if (!Number.isFinite(sec)) return
    currentSec.value = clamp(sec, windowStart.value, windowEnd.value)
  }

  /** Apply a new visible window, enforcing the minimum span and pausing playback. */
  function setWindow(start: number, end: number): void {
    const max = maxSec.value
    let nextStart = clamp(Math.round(start), 0, max)
    let nextEnd = clamp(Math.round(end), 0, max)
    if (nextEnd < nextStart) [nextStart, nextEnd] = [nextEnd, nextStart]
    const minSpan = Math.min(COMPARE_MIN_WINDOW_SPAN, max)
    if (nextEnd - nextStart < minSpan) {
      if (nextStart + minSpan <= max) {
        nextEnd = nextStart + minSpan
      } else {
        nextEnd = max
        nextStart = Math.max(0, nextEnd - minSpan)
      }
    }
    pause()
    windowStart.value = nextStart
    windowEnd.value = nextEnd
    refSec.value = null
    selectedEvent.value = null
    currentSec.value = clamp(currentSec.value, nextStart, nextEnd)
  }

  function fullMatch(): void {
    const max = maxSec.value
    windowStart.value = 0
    windowEnd.value = max
    refSec.value = null
    selectedEvent.value = null
    currentSec.value = clamp(currentSec.value, 0, max)
  }

  /** Zoom the window to an event, seek to it and set the 1-min-before reference. */
  function selectEvent(event: MatchEvent): void {
    if (!meta.value) return
    const max = maxSec.value
    const t = clamp(Math.round(event.t_sec), 0, max)
    const zoom = zoomSec.value
    setWindow(t - zoom, t + zoom)
    selectedEvent.value = event
    refSec.value = Math.max(0, t - 60)
    seek(t)
  }

  return {
    games,
    selectedSlug,
    meta,
    outcome,
    frames,
    loadingIndex,
    loadingMeta,
    loadingOutcomes,
    loadingByOutcome,
    allOutcomesLoaded,
    error,
    venueA,
    venueB,
    venues,
    venueAIndex,
    venueBIndex,
    currentFrame,
    currentSec,
    maxSec,
    clockText,
    windowLabel,
    title,
    phases,
    venueMids,
    outcomeMids,
    playing,
    speed,
    windowStart,
    windowEnd,
    zoomSec,
    refSec,
    selectedEvent,
    minorEvents,
    showLadder,
    depthRange,
    depthUnit,
    heatmapFullRange,
    load,
    selectGame,
    setOutcome,
    setVenue,
    setSpeed,
    lookupMid,
    play,
    pause,
    togglePlay,
    seek,
    setWindow,
    fullMatch,
    selectEvent,
  }
})
