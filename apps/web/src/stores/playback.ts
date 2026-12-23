import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { DEFAULT_SPEED } from '../shared/constants'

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

  function tick(frameMs: number): void {
    if (!playing.value) return
    if (lastFrameMs !== null) {
      const dt = (frameMs - lastFrameMs) / 1000
      const next = currentSec.value + dt * speed.value
      if (next >= rangeEnd.value) {
        currentSec.value = rangeEnd.value
        playing.value = false
        stopLoop()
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
    playing.value = false
    stopLoop()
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

  function reset(nSeconds = 0): void {
    pause()
    speed.value = DEFAULT_SPEED
    currentSec.value = 0
    setDuration(nSeconds)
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
    setDuration,
    reset,
  }
})
