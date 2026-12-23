import { nextTick } from 'vue'
import { ArrayBufferTarget, Muxer } from 'mp4-muxer'
import { COMPARE_EXPORT, COMPARE_EXPORT_LABELS } from '../../shared/constants'
import { buildSnapshotSvg, getSnapshotCss } from './snapshot'

export interface ExportVideoOptions {
  lengthSec: number
  windowStart: number
  windowEnd: number
  seek: (sec: number) => void
  onStatus: (message: string) => void
  isCancelled: () => boolean
}

export type ExportVideoOutcome =
  | { kind: 'done'; blob: Blob }
  | { kind: 'cancelled' }
  | { kind: 'unsupported' }
  | { kind: 'error'; message: string }

export function isVideoExportSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof (window as Window & { VideoEncoder?: unknown }).VideoEncoder !==
      'undefined' &&
    typeof (window as Window & { VideoFrame?: unknown }).VideoFrame !==
      'undefined'
  )
}

function yieldToPage(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0))
}

export async function runExportVideo(
  options: ExportVideoOptions,
): Promise<ExportVideoOutcome> {
  if (!isVideoExportSupported()) return { kind: 'unsupported' }
  const fps = COMPARE_EXPORT.fps
  const totalFrames = Math.max(1, options.lengthSec * fps)
  const width = document.body.clientWidth
  const height = document.body.scrollHeight
  const scale = Math.min(
    1,
    COMPARE_EXPORT.maxWidth / width,
    Math.sqrt(COMPARE_EXPORT.maxArea / (width * height)),
    COMPARE_EXPORT.maxHeight / height,
  )
  const outWidth = Math.max(2, Math.floor((width * scale) / 2) * 2)
  const outHeight = Math.max(2, Math.floor((height * scale) / 2) * 2)

  const canvas = document.createElement('canvas')
  canvas.width = outWidth
  canvas.height = outHeight
  const ctx = canvas.getContext('2d')
  if (!ctx) return { kind: 'error', message: 'Canvas unavailable' }

  const muxer = new Muxer({
    target: new ArrayBufferTarget(),
    video: { codec: 'avc', width: outWidth, height: outHeight },
    fastStart: 'in-memory',
  })
  let encoderError: unknown = null
  const encoder = new VideoEncoder({
    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    error: (error) => {
      encoderError = error
    },
  })

  try {
    const css = await getSnapshotCss()
    encoder.configure({
      codec: COMPARE_EXPORT.codec,
      width: outWidth,
      height: outHeight,
      bitrate: COMPARE_EXPORT.bitrate,
      framerate: fps,
    })

    const span = Math.max(0, options.windowEnd - options.windowStart)
    const bg = getComputedStyle(document.documentElement)
      .getPropertyValue('--color-bg')
      .trim()

    for (let i = 0; i < totalFrames; i += 1) {
      if (options.isCancelled()) return { kind: 'cancelled' }
      const t =
        totalFrames > 1
          ? options.windowStart + (span * i) / (totalFrames - 1)
          : options.windowStart
      options.seek(t)
      await nextTick()

      const svg = buildSnapshotSvg(width, height, css)
      const image = new Image()
      image.src =
        'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
      await image.decode()

      ctx.fillStyle = bg || 'transparent'
      ctx.fillRect(0, 0, outWidth, outHeight)
      ctx.drawImage(image, 0, 0, outWidth, outHeight)

      const frame = new VideoFrame(canvas, {
        timestamp: (i * 1_000_000) / fps,
        duration: 1_000_000 / fps,
      })
      encoder.encode(frame, {
        keyFrame: i % COMPARE_EXPORT.keyFrameInterval === 0,
      })
      frame.close()
      if (encoderError) throw encoderError

      options.onStatus(
        `${COMPARE_EXPORT_LABELS.renderingPrefix}${i + 1}/${totalFrames}`,
      )
      await yieldToPage()
    }

    await encoder.flush()
    if (encoderError) throw encoderError
    muxer.finalize()
    const buffer = (muxer.target as ArrayBufferTarget).buffer
    return {
      kind: 'done',
      blob: new Blob([buffer], { type: COMPARE_EXPORT.mimeType }),
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    return { kind: 'error', message }
  } finally {
    if (encoder.state !== 'closed') encoder.close()
  }
}

export function downloadExportBlob(blob: Blob, filenameBase?: string | null): void {
  const base = filenameBase?.trim() || COMPARE_EXPORT.filenameBase
  const filename = `${base}.mp4`
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
