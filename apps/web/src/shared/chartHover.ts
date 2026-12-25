import { ref, type Ref } from 'vue'
import { CHART_HOVER } from './constants'

export interface ChartHoverItem {
  key: string
  label: string
  value: string
  color?: string
}

export interface ChartHoverState {
  sec: number
  source: string
}

const hoverState = ref<ChartHoverState | null>(null)
let rafId: number | null = null
let pendingState: ChartHoverState | null = null

function flushPending(): void {
  rafId = null
  if (pendingState == null) return
  const next = pendingState
  pendingState = null
  if (hoverState.value?.sec !== next.sec || hoverState.value?.source !== next.source) {
    hoverState.value = next
  }
}

export function useChartHover(): Ref<ChartHoverState | null> {
  return hoverState
}

export function setHoverSec(sec: number, source: string): void {
  pendingState = { sec, source }
  if (rafId === null) rafId = requestAnimationFrame(flushPending)
}

export function clearHoverSec(source?: string): void {
  const isSource =
    source === undefined ||
    pendingState?.source === source ||
    hoverState.value?.source === source
  if (!isSource) return
  pendingState = null
  if (rafId !== null) {
    cancelAnimationFrame(rafId)
    rafId = null
  }
  hoverState.value = null
}

export function hoverReadoutLeftPx(
  hoverXPx: number,
  plotLeftPx: number,
  plotWidthPx: number,
  readoutWidthPx: number,
): number {
  const offset = CHART_HOVER.readoutOffsetPx
  const plotRight = plotLeftPx + plotWidthPx
  const maxLeft = plotLeftPx + Math.max(0, plotWidthPx - readoutWidthPx)
  const rightOfLine = hoverXPx + offset
  const chosen =
    rightOfLine + readoutWidthPx <= plotRight ? rightOfLine : hoverXPx - readoutWidthPx - offset
  return Math.min(maxLeft, Math.max(plotLeftPx, chosen))
}
