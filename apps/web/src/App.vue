<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, watch } from 'vue'
import {
  APP_TAGLINE,
  APP_TITLE,
  DEFAULT_OUTCOME,
  DEPTH_SECTION_LINKS,
  FOOTER_NOTE,
  LABELS,
  PLAYBACK_COLORS,
  SPEEDS,
} from './shared/constants'
import { getBookIndex } from './data/bookIndex'
import { formatMid, getScoreStretches } from './shared/compare'
import {
  buildMatchClock,
  buildPhaseBands,
  buildPhaseMarkers,
  getGameOptions,
  getRouteHrefs,
} from './shared/matchTimeline'
import { handlePlaybackSpaceKeydown } from './shared/playbackKeys'
import { subscribeSystemTheme } from './shared/theme'
import type { TimelineMarker } from './shared/timeline'
import type { MatchEvent, Outcome } from './shared/types'
import { kickoffSec } from './shared/urlState'
import MatchMeta from './shared/MatchMeta.vue'
import RailDrawer from './shared/RailDrawer.vue'
import TopBar from './shared/TopBar.vue'
import { useGameStore } from './stores/game'
import { matchEventKey, useFiltersStore } from './stores/filters'
import { usePlaybackStore } from './stores/playback'
import Timeline from './features/timeline/Timeline.vue'
import VenueList from './features/venues/VenueList.vue'
import DepthChart from './features/depth-chart/DepthChart.vue'
import WalkCharts from './features/walk-charts/WalkCharts.vue'
import MetricsTable from './features/metrics-table/MetricsTable.vue'
import Warnings from './features/warnings/Warnings.vue'
import ComparisonPage from './pages/ComparisonPage.vue'

const isCompareRoute = window.location.pathname.startsWith('/compare')
const store = useGameStore()
const filters = useFiltersStore()
const playback = usePlaybackStore()
let unsubscribeTheme: (() => void) | null = null

const speedOptions = SPEEDS.map((value) => ({ value, label: `${value}×` }))

const gameOptions = computed(() => getGameOptions(store.games))

const hrefs = computed(() =>
  getRouteHrefs({
    game: store.selectedSlug,
    outcome: store.outcome,
    t: playback.currentSec,
  }),
)

const aggregateMid = computed(() => {
  const meta = store.meta
  const book = store.book
  if (!meta || !book) return null
  const aggregateVenue =
    meta.venues.find((venue) => venue.slug === 'all') ??
    meta.venues[meta.venues.length - 1] ??
    null
  if (!aggregateVenue) return null
  const t = Math.min(
    Math.max(0, Math.round(playback.currentSec)),
    Math.max(0, meta.n_seconds - 1),
  )
  return getBookIndex(book).rowAt(aggregateVenue.index, t)?.mid_c ?? null
})

const outcomes = computed(() => {
  const meta = store.meta
  const finished = [
    { outcome: 'home' as Outcome, label: meta?.home_team ?? store.selectedGame?.home_team ?? 'Home' },
    { outcome: 'draw' as Outcome, label: 'Draw' },
    { outcome: 'away' as Outcome, label: meta?.away_team ?? store.selectedGame?.away_team ?? 'Away' },
  ]
  return finished.map((item) => {
    if (item.outcome !== store.outcome) return { ...item, midText: undefined }
    return {
      ...item,
      midText: store.loadingBook ? 'Loading…' : formatMid(aggregateMid.value),
    }
  })
})

const clock = computed(() => {
  if (!store.meta || playback.duration <= 0) {
    return { primary: '—', period: '' }
  }
  return buildMatchClock(store.meta, playback.currentSec)
})

const bands = computed(() => buildPhaseBands(store.meta, playback.duration - 1))

function isMarkerEvent(event: MatchEvent): boolean {
  return event.type === 'GOAL' || event.type.includes('CARD')
}

function markerColor(event: MatchEvent): string {
  if (event.type === 'GOAL') return PLAYBACK_COLORS.goalMarker
  if (event.type.includes('RED')) return PLAYBACK_COLORS.redCardMarker
  return PLAYBACK_COLORS.yellowCardMarker
}

interface PlaybackMarker extends TimelineMarker {
  event: MatchEvent
}

const markers = computed<PlaybackMarker[]>(() => {
  if (!store.meta || playback.duration <= 0) return []
  return store.meta.events.filter(isMarkerEvent).map((event, index) => {
    const minute = event.minute > 0 ? `${event.minute}' ` : ''
    const team = event.team_name ? ` — ${event.team_name}` : ''
    const active = filters.drilledKey === matchEventKey(event)
    const baseTitle = `${minute}${event.label}${team}`
    return {
      key: `${event.type}-${event.t_sec}-${index}`,
      event,
      tSec: event.t_sec,
      shape: event.type === 'GOAL' ? 'goal' : 'card',
      color: markerColor(event),
      title: active
        ? `Exit drill-down for ${baseTitle}`
        : `Drill down to ${baseTitle} (±10 min)`,
      ariaLabel: `Drill down to ${baseTitle}`,
      active,
      interactive: true,
    }
  })
})

const phaseMarkers = computed(() =>
  playback.duration <= 0 ? [] : buildPhaseMarkers(store.meta),
)

const scoreStretches = computed(() =>
  store.meta ? getScoreStretches(store.meta) : [],
)

const drillLabel = computed(() => {
  const event = filters.drilledEvent
  if (!event) return ''
  const minute = event.minute > 0 ? `${event.minute}' ` : ''
  const team = event.team_name ? ` — ${event.team_name}` : ''
  return `${minute}${event.label}${team}`
})

watch(
  () => store.meta?.game ?? null,
  () => {
    playback.reset(store.meta?.n_seconds ?? 0, store.startSec)
  },
  { immediate: true },
)

function seekTo(tSec: number): void {
  playback.pause()
  playback.seek(tSec)
  playback.syncTimeToUrl()
}

function onMarkerClick(marker: TimelineMarker): void {
  const match = markers.value.find((item) => item.key === marker.key)
  if (match) filters.toggleDrill(match.event)
}

function onSliderInput(sec: number): void {
  playback.scrub(sec)
}

function onSliderSeekEnd(sec: number): void {
  playback.seek(sec)
  playback.syncTimeToUrl()
}

function onGameChange(slug: string): void {
  void store.selectGame(slug)
}

function onOutcomeChange(next: Outcome): void {
  if (!store.meta || next === store.outcome || store.loadingBook) return
  playback.pause()
  void store.loadOutcome(next)
}

function onSpeedChange(value: number): void {
  if (Number.isFinite(value) && value > 0) playback.speed = value
}

function onKeydown(event: KeyboardEvent): void {
  handlePlaybackSpaceKeydown(event, () => playback.toggle())
}

function resetAll(): void {
  filters.exitDrill()
  filters.resetVenues()
  filters.resetDepthControls()
  playback.reset(store.meta?.n_seconds ?? 0, kickoffSec(store.meta))
  if (store.meta && store.outcome !== DEFAULT_OUTCOME) {
    void store.loadOutcome(DEFAULT_OUTCOME)
  }
}

onMounted(() => {
  unsubscribeTheme = subscribeSystemTheme()
  if (!isCompareRoute) {
    void store.loadGames()
    window.addEventListener('keydown', onKeydown)
  }
})
onBeforeUnmount(() => {
  unsubscribeTheme?.()
  if (!isCompareRoute) {
    window.removeEventListener('keydown', onKeydown)
    playback.pause()
  }
})
</script>

<template>
  <ComparisonPage v-if="isCompareRoute" />
  <main v-else class="app-shell">
    <TopBar
      page="depth"
      :depth-href="hrefs.depthHref"
      :compare-href="hrefs.compareHref"
      :game-options="gameOptions"
      :game-value="store.selectedSlug"
      :game-disabled="store.loadingIndex || store.loadingMeta"
      :outcomes="outcomes"
      :outcome="store.outcome"
      :outcome-disabled="store.loadingBook || !store.meta"
      :playing="playback.playing"
      :play-disabled="playback.duration <= 0"
      :speed="playback.speed"
      :speed-options="speedOptions"
      :clock-primary="clock.primary"
      :clock-period="clock.period"
      :slider-value="playback.sliderValue"
      :slider-min="playback.rangeStart"
      :slider-max="playback.rangeEnd"
      :slider-disabled="playback.duration <= 0"
      :slider-aria-label="LABELS.sliderAria"
      :phase-bands="bands"
      :markers="markers"
      :phase-markers="phaseMarkers"
      :score-stretches="scoreStretches"
      :drill-label="drillLabel"
      :section-links="DEPTH_SECTION_LINKS"
      @game-change="onGameChange"
      @outcome-change="onOutcomeChange"
      @toggle-play="playback.toggle()"
      @speed-change="onSpeedChange"
      @slider-input="onSliderInput"
      @slider-seek-end="onSliderSeekEnd"
      @scrub-start="playback.pause()"
      @marker-click="onMarkerClick"
      @phase-seek="seekTo"
      @drill-exit="filters.exitDrill()"
    />

    <div class="shell-body">
      <RailDrawer>
        <header class="brand">
          <h1 class="app-title">{{ APP_TITLE }}</h1>
          <p class="tagline">{{ APP_TAGLINE }}</p>
        </header>
        <p v-if="store.error" class="error" role="alert">{{ store.error }}</p>
        <div class="rail-section">
          <VenueList />
        </div>
        <div class="rail-section">
          <MatchMeta
            :meta="store.meta"
            :loading-meta="store.loadingMeta"
            :outcome="store.outcome"
            :loading-book="store.loadingBook"
            :book-row-count="store.book?.rowCount ?? null"
            :current-sec="playback.currentSec"
          />
        </div>
        <div class="rail-section rail-actions">
          <button type="button" class="reset-button" :disabled="!store.meta" @click="resetAll">
            {{ LABELS.reset }}
          </button>
        </div>
        <div class="rail-section">
          <Timeline />
        </div>
      </RailDrawer>
      <section class="right-pane">
        <DepthChart />
        <WalkCharts />
        <MetricsTable />
      </section>
    </div>
    <footer class="notes-band">
      <Warnings />
      <span class="notes-static">{{ FOOTER_NOTE }}</span>
    </footer>
  </main>
</template>
