import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { DEFAULT_SPEED } from '../shared/constants'
import { writeRouteState } from '../shared/urlState'

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

export const usePlaybackStore = defineStore('playback', () => {
  const currentSec = ref(0)
  const playing = ref(false)
  const speed = ref<number>(DEFAULT_SPEED)
  const duration = ref(0)
  const rangeStart = ref(0)
  const rangeEnd = ref(0)

  let rafId: number | null = null
  let lastFrameMs: number | null = null

  const sliderValue = computed(() => Math.round(currentSec.value))
  const span = computed(() => Math.max(0, rangeEnd.value - rangeStart.value))

  function stopLoop(): void {
    if (rafId !== null) {
      cancelAnimationFrame(rafId)
      rafId = null
    }
    lastFrameMs = null
  }

  function syncTimeToUrl(): void {
    if (duration.value <= 0) return
    writeRouteState({ t: Math.round(currentSec.value) })
  }

  function tick(frameMs: number): void {
    if (!playing.value) return
    if (lastFrameMs !== null) {
      const dt = (frameMs - lastFrameMs) / 1000
      const next = currentSec.value + dt * speed.value
      if (next >= rangeEnd.value) {
        currentSec.value = rangeEnd.value
        pause()
        return
      }
      currentSec.value = next
    }
    lastFrameMs = frameMs
    rafId = requestAnimationFrame(tick)
  }

  function play(): void {
    if (duration.value <= 0 || playing.value) return
    if (currentSec.value >= rangeEnd.value) {
      currentSec.value = rangeStart.value
    }
    playing.value = true
    stopLoop()
    rafId = requestAnimationFrame(tick)
  }

  function pause(): void {
    const wasPlaying = playing.value
    playing.value = false
    stopLoop()
    if (wasPlaying) syncTimeToUrl()
  }

  function toggle(): void {
    if (playing.value) pause()
    else play()
  }

  function seek(sec: number): void {
    if (duration.value <= 0) {
      currentSec.value = 0
      return
    }
    currentSec.value = clamp(sec, rangeStart.value, rangeEnd.value)
  }

  function scrub(sec: number): void {
    pause()
    seek(sec)
  }

  function setDuration(nSeconds: number): void {
    const safe = Math.max(0, Math.floor(nSeconds))
    duration.value = safe
    rangeStart.value = 0
    rangeEnd.value = Math.max(0, safe - 1)
    currentSec.value = clamp(currentSec.value, rangeStart.value, rangeEnd.value)
    if (safe <= 0) pause()
  }

  /** Narrow the active slider/chart window (drill-down) without changing total duration. */
  function setViewRange(start: number, end: number): void {
    const max = Math.max(0, duration.value - 1)
    const safeStart = clamp(Math.floor(start), 0, max)
    const safeEnd = clamp(Math.floor(end), safeStart, max)
    rangeStart.value = safeStart
    rangeEnd.value = safeEnd
    currentSec.value = clamp(currentSec.value, safeStart, safeEnd)
  }

  /** Restore the full window while keeping the current playback time if it fits. */
  function clearViewRange(): void {
    const max = Math.max(0, duration.value - 1)
    rangeStart.value = 0
    rangeEnd.value = max
    currentSec.value = clamp(currentSec.value, rangeStart.value, rangeEnd.value)
  }

  function reset(nSeconds = 0, startSec = 0): void {
    pause()
    speed.value = DEFAULT_SPEED
    currentSec.value = startSec
    setDuration(nSeconds)
    syncTimeToUrl()
  }

  return {
    currentSec,
    sliderValue,
    playing,
    speed,
    duration,
    rangeStart,
    rangeEnd,
    span,
    play,
    pause,
    toggle,
    seek,
    scrub,
    syncTimeToUrl,
    setDuration,
    setViewRange,
    clearViewRange,
    reset,
  }
})
