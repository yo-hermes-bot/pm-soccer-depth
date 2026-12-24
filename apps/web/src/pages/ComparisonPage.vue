<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted } from 'vue'
import {
  APP_TAGLINE,
  APP_TITLE,
  COMPARE_SPEEDS,
  COMPARE_TIMELINE_LABELS,
  COMPARE_VENUE_COLORS,
  FOOTER_NOTE,
  LABELS,
  PLAYBACK_COLORS,
} from '../shared/constants'
import { formatClock, formatMid, getCompareEvents } from '../shared/compare'
import {
  buildMatchClock,
  buildPhaseBands,
  buildPhaseMarkers,
  buildScoreStretches,
  getGameOptions,
  getRouteHrefs,
} from '../shared/matchTimeline'
import { handlePlaybackSpaceKeydown } from '../shared/playbackKeys'
import type { TimelineMarker } from '../shared/timeline'
import type { Outcome } from '../shared/types'
import DropdownSelect from '../shared/DropdownSelect.vue'
import MatchMeta from '../shared/MatchMeta.vue'
import TopBar from '../shared/TopBar.vue'
import { useCompareStore } from '../stores/compare'
import CompareTools from '../features/compare-tools/CompareTools.vue'
import CompareEvents from '../features/compare-events/CompareEvents.vue'
import CompareBooks from '../features/compare-books/CompareBooks.vue'
import CompareHeatmap from '../features/compare-heatmap/CompareHeatmap.vue'
import CompareCharts from '../features/compare-charts/CompareCharts.vue'

const store = useCompareStore()

const venueOptions = computed<Array<{ value: string; label: string }>>(() =>
  store.venues.map((venue) => ({ value: venue.slug, label: venue.label })),
)

const gameOptions = computed(() => getGameOptions(store.games))

const hrefs = computed(() =>
  getRouteHrefs({
    game: store.selectedSlug,
    outcome: store.outcome,
    t: store.currentSec,
  }),
)

const outcomes = computed(() =>
  store.outcomeMids.map((item) => ({
    outcome: item.outcome,
    label: item.label,
    midText: store.loadingByOutcome[item.outcome]
      ? 'Loading…'
      : formatMid(item.mid),
  })),
)

const speedOptions: Array<{ value: number; label: string }> = COMPARE_SPEEDS.map((value) => ({
  value,
  label: `${value}×`,
}))

const clockPeriod = computed(
  () => buildMatchClock(store.meta, Math.round(store.currentSec)).period,
)

const bands = computed(() => buildPhaseBands(store.meta, store.maxSec))

function isRedCard(type: string): boolean {
  return /RED|SECOND_YELLOW/.test(type)
}

const markers = computed<TimelineMarker[]>(() => {
  const meta = store.meta
  if (!meta) return []
  return getCompareEvents(meta, store.minorEvents).flatMap<TimelineMarker>((item) => {
    if (item.icon === '•') return []
    const t = item.event.t_sec
    const type = item.event.type
    const title = `${item.label} ${formatClock(Math.round(t), store.phases)}`
    const key = `${item.index}-${type}`
    if (type === 'GOAL') {
      return [
        {
          key,
          tSec: t,
          shape: 'goal',
          color: PLAYBACK_COLORS.goalMarker,
          title,
          ariaLabel: title,
        },
      ]
    }
    if (type === 'YELLOW_CARD' || isRedCard(type)) {
      return [
        {
          key,
          tSec: t,
          shape: 'card',
          color: isRedCard(type)
            ? PLAYBACK_COLORS.redCardMarker
            : PLAYBACK_COLORS.yellowCardMarker,
          title,
          ariaLabel: title,
        },
      ]
    }
    return [
      {
        key,
        tSec: t,
        shape: 'icon',
        icon: item.icon,
        title,
        ariaLabel: title,
      },
    ]
  })
})

const phaseMarkers = computed(() => buildPhaseMarkers(store.meta))

const scoreStretches = computed(() => buildScoreStretches(store.meta))

const playDisabled = computed(() => !store.meta || store.windowEnd <= store.windowStart)

function onVenueChange(side: 'a' | 'b', slug: string): void {
  store.setVenue(side, slug)
}

function onGameChange(slug: string): void {
  void store.selectGame(slug)
}

function onOutcomeChange(next: Outcome): void {
  store.setOutcome(next)
}

function onSliderInput(sec: number): void {
  store.seek(sec)
}

function onSliderSeekEnd(sec: number): void {
  store.seek(sec)
  if (!store.playing) store.syncTimeToUrl()
}

function onPhaseSeek(sec: number): void {
  store.seek(sec)
  if (!store.playing) store.syncTimeToUrl()
}

function onKeydown(event: KeyboardEvent): void {
  handlePlaybackSpaceKeydown(event, () => store.togglePlay())
}

onMounted(() => {
  void store.load()
  window.addEventListener('keydown', onKeydown)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
  store.pause()
})
</script>

<template>
  <main class="app-shell compare-shell">
    <TopBar
      page="compare"
      :depth-href="hrefs.depthHref"
      :compare-href="hrefs.compareHref"
      :game-options="gameOptions"
      :game-value="store.selectedSlug"
      :game-disabled="store.loadingIndex || store.loadingMeta"
      :outcomes="outcomes"
      :outcome="store.outcome"
      :outcome-disabled="!store.meta"
      :playing="store.playing"
      :play-disabled="playDisabled"
      :speed="store.speed"
      :speed-options="speedOptions"
      :clock-primary="store.clockText"
      :clock-period="clockPeriod"
      :slider-value="store.currentSec"
      :slider-min="store.windowStart"
      :slider-max="store.windowEnd"
      :slider-disabled="playDisabled"
      :slider-aria-label="LABELS.sliderAria"
      :phase-bands="bands"
      :markers="markers"
      :phase-markers="phaseMarkers"
      :score-stretches="scoreStretches"
      @game-change="onGameChange"
      @outcome-change="onOutcomeChange"
      @toggle-play="store.togglePlay()"
      @speed-change="store.setSpeed"
      @slider-input="onSliderInput"
      @slider-seek-end="onSliderSeekEnd"
      @phase-seek="onPhaseSeek"
    />

    <div class="shell-body">
      <aside class="left-pane">
        <header class="brand">
          <h1 class="app-title">{{ APP_TITLE }}</h1>
          <p class="tagline">{{ APP_TAGLINE }}</p>
        </header>

        <p v-if="store.error" class="error" role="alert">{{ store.error }}</p>

        <div class="rail-section">
          <h2 class="section-title">Venues</h2>
          <div class="venue-controls">
            <div class="venue-select">
              <span class="venue-tag" :style="{ color: COMPARE_VENUE_COLORS.a }">A</span>
              <DropdownSelect
                class="venue-dropdown"
                :modelValue="store.venueA"
                :options="venueOptions"
                :ariaLabel="COMPARE_TIMELINE_LABELS.venueA"
                @update:modelValue="onVenueChange('a', $event)"
              />
            </div>
            <div class="venue-select">
              <span class="venue-tag" :style="{ color: COMPARE_VENUE_COLORS.b }">B</span>
              <DropdownSelect
                class="venue-dropdown"
                :modelValue="store.venueB"
                :options="venueOptions"
                :ariaLabel="COMPARE_TIMELINE_LABELS.venueB"
                @update:modelValue="onVenueChange('b', $event)"
              />
            </div>
          </div>
        </div>

        <div v-if="store.meta" class="rail-section">
          <CompareEvents />
        </div>

        <div class="rail-section">
          <MatchMeta
            :meta="store.meta"
            :loading-meta="store.loadingMeta"
            :outcome="store.outcome"
            :loading-book="store.loadingByOutcome[store.outcome]"
            :book-row-count="store.currentFrame?.rowCount ?? null"
          />
        </div>
      </aside>

      <section class="right-pane">
        <section
          v-if="store.loadingIndex || store.loadingMeta || store.loadingOutcomes"
          class="compare-loading"
        >
          <p>Loading match data…</p>
        </section>

        <template v-else-if="store.meta">
          <CompareTools />
          <CompareBooks />
          <CompareHeatmap />
          <CompareCharts />
        </template>
      </section>
    </div>

    <footer class="notes-band">
      <span class="notes-static">{{ FOOTER_NOTE }}</span>
    </footer>
  </main>
</template>

<style scoped>
.compare-shell {
  font-variant-numeric: tabular-nums;
  --timeline-phase-first-half: #14b8a6;
  --timeline-phase-half-time: var(--color-chart-mid);
  --timeline-phase-second-half: var(--color-ask);
}

.section-title {
  margin: 0 0 var(--space-sm);
  font-family: var(--font-family);
  font-size: var(--font-md);
  font-weight: var(--weight-semibold);
  letter-spacing: var(--tracking-normal);
  color: var(--color-text);
}

.venue-controls {
  display: flex;
  flex-direction: column;
  gap: var(--space-sm);
}

.venue-select {
  display: flex;
  align-items: center;
  gap: var(--space-sm);
  min-width: 0;
}

.venue-tag {
  flex: 0 0 auto;
  font-family: var(--font-mono);
  font-size: var(--font-sm);
  font-weight: var(--weight-bold);
}

.venue-dropdown {
  flex: 1;
  min-width: 0;
}

.compare-loading {
  padding: var(--space-md) var(--space-lg);
}

.compare-loading p {
  margin: 0;
  color: var(--color-muted);
  font-family: var(--font-mono);
  font-size: var(--font-sm);
}
</style>
