<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { LABELS, TOP_BAR_LABELS } from './constants'
import type {
  TimelineMarker,
  TimelinePhaseBand,
  TimelinePhaseMarker,
  TimelineScoreStretch,
} from './timeline'
import type { Outcome } from './types'
import DropdownSelect from './DropdownSelect.vue'
import TimelineSlider from './TimelineSlider.vue'

export interface TopBarGameOption {
  value: string
  label: string
}

export interface TopBarOutcome {
  outcome: Outcome
  label: string
  midText?: string
}

export interface TopBarSpeedOption {
  value: number
  label: string
}

export interface TopBarSectionLink {
  id: string
  label: string
}

const props = withDefaults(
  defineProps<{
    page: 'depth' | 'compare'
    depthHref: string
    compareHref: string
    gameOptions: readonly TopBarGameOption[]
    gameValue: string | null
    gameDisabled?: boolean
    outcomes: readonly TopBarOutcome[]
    outcome: Outcome
    outcomeDisabled?: boolean
    playing: boolean
    playDisabled?: boolean
    speed: number
    speedOptions: readonly TopBarSpeedOption[]
    clockPrimary: string
    clockPeriod?: string
    sliderValue: number
    sliderMin: number
    sliderMax: number
    sliderDisabled?: boolean
    sliderAriaLabel: string
    phaseBands?: TimelinePhaseBand[]
    markers?: TimelineMarker[]
    phaseMarkers?: TimelinePhaseMarker[]
    scoreStretches?: TimelineScoreStretch[]
    drillLabel?: string
    sectionLinks?: readonly TopBarSectionLink[]
  }>(),
  {
    gameDisabled: false,
    outcomeDisabled: false,
    playDisabled: false,
    clockPeriod: '',
    sliderDisabled: false,
    phaseBands: () => [],
    markers: () => [],
    phaseMarkers: () => [],
    scoreStretches: () => [],
    drillLabel: '',
    sectionLinks: () => [],
  },
)

const emit = defineEmits<{
  'game-change': [slug: string]
  'outcome-change': [outcome: Outcome]
  'toggle-play': []
  'speed-change': [speed: number]
  'slider-input': [sec: number]
  'slider-seek-end': [sec: number]
  'scrub-start': []
  'marker-click': [marker: TimelineMarker]
  'phase-seek': [sec: number]
  'drill-exit': []
}>()

function onGameChange(slug: string): void {
  emit('game-change', slug)
}

function onOutcomeClick(item: TopBarOutcome): void {
  if (props.outcomeDisabled || item.outcome === props.outcome) return
  emit('outcome-change', item.outcome)
}

const scrolled = ref(false)
const headerRef = ref<HTMLElement | null>(null)
const playbackRef = ref<HTMLElement | null>(null)
const activeSection = ref<string | null>(null)

function updateActiveSection(): void {
  if (props.sectionLinks.length === 0) {
    activeSection.value = null
    return
  }
  const stickyHeight =
    window.innerWidth <= 900
      ? (playbackRef.value?.offsetHeight ?? 0)
      : (headerRef.value?.offsetHeight ?? 0)
  const anchor = stickyHeight + 16
  let current: string | null = null
  for (const link of props.sectionLinks) {
    const target = document.getElementById(link.id)
    if (target && target.getBoundingClientRect().top <= anchor) current = link.id
  }
  const maxScroll = document.documentElement.scrollHeight - window.innerHeight
  if (maxScroll > 0 && window.scrollY >= maxScroll - 2) {
    current = props.sectionLinks[props.sectionLinks.length - 1].id
  }
  activeSection.value = current
}

function onScroll(): void {
  scrolled.value = window.scrollY > 0
  updateActiveSection()
}

onMounted(() => {
  onScroll()
  window.addEventListener('scroll', onScroll, { passive: true })
})

onBeforeUnmount(() => {
  window.removeEventListener('scroll', onScroll)
})
</script>

<template>
  <header ref="headerRef" class="top-bar" :class="{ scrolled }">
    <div class="top-bar-row top-bar-row--primary">
      <nav class="page-switch" :aria-label="TOP_BAR_LABELS.pageAria">
        <a
          class="page-link"
          :href="depthHref"
          :aria-current="page === 'depth' ? 'page' : undefined"
        >
          {{ TOP_BAR_LABELS.depthPage }}
        </a>
        <a
          class="page-link"
          :href="compareHref"
          :aria-current="page === 'compare' ? 'page' : undefined"
        >
          {{ TOP_BAR_LABELS.comparePage }}
        </a>
      </nav>

      <DropdownSelect
        class="top-bar-game"
        :modelValue="gameValue ?? ''"
        :options="gameOptions"
        :ariaLabel="TOP_BAR_LABELS.gameAria"
        :disabled="gameDisabled || gameOptions.length === 0"
        @update:modelValue="onGameChange"
      />

      <nav
        v-if="sectionLinks.length > 0"
        class="section-switch"
        :aria-label="TOP_BAR_LABELS.sectionAria"
      >
        <a
          v-for="link in sectionLinks"
          :key="link.id"
          class="page-link section-link"
          :href="`#${link.id}`"
          :aria-current="activeSection === link.id ? 'true' : undefined"
        >
          {{ link.label }}
        </a>
      </nav>

      <div class="outcome-group" role="group" :aria-label="TOP_BAR_LABELS.outcomeAria">
        <button
          v-for="item in outcomes"
          :key="item.outcome"
          type="button"
          class="outcome-button"
          :class="{ active: outcome === item.outcome }"
          :data-outcome="item.outcome"
          :disabled="outcomeDisabled"
          :aria-pressed="outcome === item.outcome"
          @click="onOutcomeClick(item)"
        >
          <span class="outcome-label">{{ item.label }}</span>
          <span v-if="item.midText !== undefined" class="outcome-mid">{{ item.midText }}</span>
        </button>
      </div>
    </div>

    <div ref="playbackRef" class="top-bar-row top-bar-row--playback">
      <button
        type="button"
        class="play-button"
        :aria-label="playing ? LABELS.playbackPauseAria : LABELS.playbackPlayAria"
        :title="playing ? LABELS.playbackPauseTitle : LABELS.playbackPlayTitle"
        :disabled="playDisabled"
        @click="emit('toggle-play')"
      >
        {{ playing ? '⏸' : '▶' }}
      </button>

      <div class="speed-control">
        <DropdownSelect
          :modelValue="speed"
          :options="speedOptions"
          :ariaLabel="LABELS.speedAria"
          :title="LABELS.speedTitle"
          @update:modelValue="emit('speed-change', $event)"
        />
      </div>

      <TimelineSlider
        class="top-bar-slider"
        :value="sliderValue"
        :min="sliderMin"
        :max="sliderMax"
        :disabled="sliderDisabled"
        :clock-text="clockPrimary"
        :ariaLabel="sliderAriaLabel"
        :phase-bands="phaseBands"
        :markers="markers"
        :phase-markers="phaseMarkers"
        :score-stretches="scoreStretches"
        @input="emit('slider-input', $event)"
        @seek-end="emit('slider-seek-end', $event)"
        @scrub-start="emit('scrub-start')"
        @marker-click="emit('marker-click', $event)"
        @phase-seek="emit('phase-seek', $event)"
      />

      <div class="match-clock">
        <div class="drill-lane">
          <button
            v-if="drillLabel"
            type="button"
            class="drill-chip"
            :title="LABELS.drillExitTitle"
            @click="emit('drill-exit')"
          >
            {{ LABELS.drilledPrefix }} {{ drillLabel }}
          </button>
        </div>
        <span class="clock-primary">{{ clockPrimary }}</span>
        <span v-if="clockPeriod" class="clock-period">{{ clockPeriod }}</span>
      </div>
    </div>
  </header>
</template>

<style scoped>
.top-bar {
  background: var(--color-panel);
  border-bottom: var(--border-width) solid transparent;
  font-variant-numeric: tabular-nums;
}

@media (min-width: 901px) {
  .top-bar {
    position: sticky;
    top: 0;
    z-index: var(--timeline-slider-sticky-z-index);
  }

  .top-bar.scrolled {
    border-bottom-color: var(--color-hairline);
  }
}

.top-bar-row {
  display: flex;
  align-items: center;
  gap: var(--top-bar-gap);
  padding: var(--top-bar-padding-y) var(--top-bar-padding-x);
}

.top-bar-row--primary {
  flex-wrap: nowrap;
  min-width: 0;
}

.page-switch {
  display: inline-flex;
  flex: 0 0 auto;
  gap: var(--space-xs);
}

.page-link {
  padding: var(--space-xs) var(--space-sm);
  border-radius: var(--radius-sm);
  color: var(--color-muted);
  font-size: var(--font-sm);
  font-weight: var(--weight-medium);
  line-height: var(--leading-tight);
  white-space: nowrap;
  text-decoration: none;
  transition:
    background-color var(--motion-fast) ease,
    color var(--motion-fast) ease;
}

.page-link:hover {
  background: var(--tint-row-hover);
  color: var(--color-text);
}

.page-link[aria-current='page'] {
  background: var(--tint-active-row);
  color: var(--color-text-strong);
  font-weight: var(--weight-semibold);
}

.section-link[aria-current='true'] {
  background: transparent;
  color: var(--color-text-strong);
  font-weight: var(--weight-semibold);
  text-decoration: underline;
  text-underline-offset: var(--space-2xs);
}

.section-switch {
  display: inline-flex;
  flex: 0 0 auto;
  gap: var(--space-xs);
}

.top-bar-game {
  flex: 1 1 auto;
  max-width: var(--top-bar-game-max-width);
  min-width: 0;
}

.outcome-group {
  display: inline-flex;
  flex: 0 1 auto;
  min-width: 0;
  margin-left: auto;
  border: var(--border-width) solid var(--color-border);
  border-radius: var(--radius-sm);
  background: var(--color-bg);
}

.outcome-button {
  display: inline-flex;
  align-items: baseline;
  gap: var(--space-xs);
  min-width: 0;
  max-width: var(--top-bar-outcome-max-width);
  padding: var(--space-xs) var(--space-sm);
  border: none;
  border-left: var(--border-width) solid var(--color-border);
  border-radius: 0;
  background: transparent;
  color: var(--color-muted);
  font: inherit;
  font-size: var(--font-sm);
  line-height: var(--leading-tight);
  white-space: nowrap;
  cursor: pointer;
  transition:
    background-color var(--motion-fast) ease,
    color var(--motion-fast) ease;
}

.outcome-button:first-child {
  border-left: none;
  border-top-left-radius: calc(var(--radius-sm) - var(--border-width));
  border-bottom-left-radius: calc(var(--radius-sm) - var(--border-width));
}

.outcome-button:last-child {
  border-top-right-radius: calc(var(--radius-sm) - var(--border-width));
  border-bottom-right-radius: calc(var(--radius-sm) - var(--border-width));
}

.outcome-button:hover:not(:disabled) {
  background: var(--tint-row-hover);
  color: var(--color-text);
}

.outcome-button.active {
  background: var(--tint-chip);
  box-shadow: inset 0 calc(-1 * var(--border-width) * 2) 0 var(--color-accent);
  color: var(--color-text-strong);
  font-weight: var(--weight-semibold);
}

.outcome-button:disabled {
  opacity: var(--disabled-opacity);
  cursor: not-allowed;
}

.outcome-label {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}

.outcome-mid {
  flex: 0 0 auto;
  font-family: var(--font-mono);
  font-size: var(--font-xs);
  color: var(--color-muted);
  white-space: nowrap;
}

.outcome-button.active .outcome-mid {
  color: var(--color-text);
}

.top-bar-row--playback {
  display: grid;
  grid-template-columns: auto auto minmax(0, 1fr) auto;
}

.play-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: var(--play-button-size);
  height: var(--play-button-size);
  padding: 0;
  border: var(--border-width) solid var(--color-border);
  border-radius: var(--radius-pill);
  background: var(--color-panel-raised);
  color: var(--color-text-strong);
  font-size: var(--font-base);
  line-height: var(--leading-tight);
  cursor: pointer;
  transition:
    border-color var(--motion-fast) ease,
    background-color var(--motion-fast) ease;
}

.play-button:hover:not(:disabled) {
  border-color: var(--color-accent);
  background: var(--tint-active-row);
}

.play-button:disabled {
  opacity: var(--disabled-opacity);
  cursor: not-allowed;
}

.speed-control {
  display: inline-flex;
}

.top-bar-slider {
  min-width: 0;
}

.match-clock {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: var(--playback-clock-gap);
  min-width: var(--playback-clock-min-width);
  font-variant-numeric: tabular-nums;
}

.drill-lane {
  display: flex;
  justify-content: flex-end;
  width: 100%;
  min-height: var(--top-bar-drill-lane-height);
}

.drill-chip {
  max-width: var(--playback-drill-max-width);
  padding: var(--space-3xs) var(--space-sm);
  border: var(--border-width) solid var(--color-accent);
  border-radius: var(--radius-pill);
  background: var(--tint-chip);
  color: var(--color-text);
  font: inherit;
  font-size: var(--font-xs);
  line-height: var(--leading-tight);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  cursor: pointer;
  transition: border-color var(--motion-fast) ease;
}

.drill-chip:hover {
  border-color: var(--color-text);
}

.clock-primary {
  font-family: var(--font-mono);
  font-size: var(--font-clock);
  font-weight: var(--weight-semibold);
  line-height: var(--leading-tight);
  letter-spacing: var(--tracking-tight);
  color: var(--color-text-strong);
  white-space: nowrap;
}

.clock-period {
  font-size: var(--font-xs);
  letter-spacing: var(--tracking-wide);
  color: var(--color-muted);
}

@media (max-width: 900px) {
  .top-bar {
    display: contents;
  }

  .top-bar-row--primary {
    flex-wrap: wrap;
    background: var(--color-panel);
  }

  .outcome-group {
    flex: 1 1 100%;
    margin-left: 0;
  }

  .outcome-button {
    flex: 1 1 0;
    align-items: center;
    justify-content: center;
    min-height: var(--touch-target-size);
  }

  .top-bar-row--playback {
    position: sticky;
    top: 0;
    z-index: var(--timeline-slider-sticky-z-index);
    grid-template-columns: auto auto minmax(0, 1fr);
    grid-template-areas:
      'play speed clock'
      'slider slider slider';
    gap: var(--space-xs) var(--top-bar-gap);
    padding: var(--space-xs) var(--top-bar-padding-x);
    background: var(--color-panel);
    border-bottom: var(--border-width) solid transparent;
  }

  .top-bar.scrolled .top-bar-row--playback {
    border-bottom-color: var(--color-hairline);
  }

  .play-button {
    grid-area: play;
  }

  .speed-control {
    grid-area: speed;
  }

  .top-bar-slider {
    grid-area: slider;
  }

  .match-clock {
    grid-area: clock;
    flex-direction: row;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 0 var(--space-xs);
    min-width: 0;
  }

  .drill-lane {
    flex-basis: 100%;
    min-height: 0;
  }

  .drill-lane:not(:has(.drill-chip)) {
    display: none;
  }

  .clock-primary {
    font-size: var(--font-title);
  }
}
</style>
