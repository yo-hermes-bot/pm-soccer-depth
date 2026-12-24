export interface TimelinePhaseBand {
  key: string
  label: string
  from: number
  to: number
  color: string
  striped?: boolean
}

export type TimelineMarkerShape = 'goal' | 'card' | 'tick'

export interface TimelineMarker {
  key: string
  tSec: number
  shape: TimelineMarkerShape
  color?: string
  title: string
  ariaLabel?: string
  active?: boolean
  interactive?: boolean
}

export interface TimelinePhaseMarker {
  key: string
  tSec: number
  short: string
  label: string
}

export interface TimelineScoreStretch {
  key: string
  from: number
  to: number
  color: string
  textColor?: string
  label: string
  showLabel?: boolean
}

export interface TimelineClippedSegment<T> {
  item: T
  key: string
  from: number
  to: number
  leftPct: number
  widthPct: number
}

export interface TimelinePositionedMarker<T> {
  item: T
  key: string
  leftPct: number
}

/** Clamp a timeline second/value to the active [min, max] window. */
export function clampTimelineValue(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min
  if (max <= min) return min
  return Math.min(max, Math.max(min, value))
}

/** Position a value as a 0..100 percentage of the active [min, max] window. */
export function timelinePct(value: number, min: number, max: number): number {
  const span = max - min
  if (!Number.isFinite(value) || !Number.isFinite(span) || span <= 0) return 0
  return clampTimelineValue(((value - min) / span) * 100, 0, 100)
}

/** Clip phase bands / score stretches to [min, max] and position them as percentages. */
export function clipTimelineSegments<T extends { key: string; from: number; to: number }>(
  segments: readonly T[] | undefined,
  min: number,
  max: number,
): TimelineClippedSegment<T>[] {
  if (!segments || max <= min) return []
  const span = max - min
  const clipped: TimelineClippedSegment<T>[] = []
  for (const item of segments) {
    if (!Number.isFinite(item.from) || !Number.isFinite(item.to)) continue
    const from = Math.max(item.from, min)
    const to = Math.min(item.to, max)
    if (to <= from) continue
    clipped.push({
      item,
      key: item.key,
      from,
      to,
      leftPct: ((from - min) / span) * 100,
      widthPct: ((to - from) / span) * 100,
    })
  }
  return clipped
}

/** Keep markers within [min, max] (inclusive) and position them as percentages. */
export function positionTimelineMarkers<T extends { key: string; tSec: number }>(
  markers: readonly T[] | undefined,
  min: number,
  max: number,
): TimelinePositionedMarker<T>[] {
  if (!markers || max <= min) return []
  const span = max - min
  const positioned: TimelinePositionedMarker<T>[] = []
  for (const item of markers) {
    if (!Number.isFinite(item.tSec)) continue
    if (item.tSec < min || item.tSec > max) continue
    positioned.push({
      item,
      key: item.key,
      leftPct: clampTimelineValue(((item.tSec - min) / span) * 100, 0, 100),
    })
  }
  return positioned
}
