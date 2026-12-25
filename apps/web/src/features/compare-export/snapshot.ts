import { COMPARE_EXPORT_STYLE } from '../../shared/constants'
import { snapshotThemeCss } from '../../shared/theme'

let cachedCss: string | null = null
let cssPromise: Promise<string> | null = null

async function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read font'))
    reader.readAsDataURL(blob)
  })
}

async function inlineFontUrls(cssText: string): Promise<string> {
  const urlPattern = /url\((['"]?)([^'")]+)\1\)/g
  const urls = new Set<string>()
  for (const match of cssText.matchAll(urlPattern)) {
    if (!match[2].startsWith('data:')) urls.add(match[2])
  }
  if (urls.size === 0) return cssText
  const replacements = new Map<string, string>()
  await Promise.all(
    [...urls].map(async (raw) => {
      try {
        const absolute = new URL(raw, document.baseURI).href
        const response = await fetch(absolute)
        if (!response.ok) return
        const blob = await response.blob()
        replacements.set(raw, await blobToDataUrl(blob))
      } catch {
        // Leave unresolved URLs in place; snapshot still renders with fallbacks.
      }
    }),
  )
  if (replacements.size === 0) return cssText
  return cssText.replace(urlPattern, (full, _quote: string, raw: string) => {
    const replacement = replacements.get(raw)
    return replacement ? `url("${replacement}")` : full
  })
}

function shouldKeepFontRule(cssText: string): boolean {
  if (!cssText.includes('@font-face')) return true
  if (!cssText.includes('unicode-range')) return true
  // Keep the Latin subsets used by the comparison page.
  return /U\+0+-0*FF\b/i.test(cssText)
}

async function collectStyles(): Promise<string> {
  const parts: string[] = []
  for (const sheet of Array.from(document.styleSheets)) {
    let rules: CSSRuleList
    try {
      rules = sheet.cssRules
    } catch {
      continue
    }
    for (const rule of Array.from(rules)) {
      const text = rule.cssText
      if (text.startsWith('@import')) continue
      if (!shouldKeepFontRule(text)) continue
      parts.push(text.includes('url(') ? await inlineFontUrls(text) : text)
    }
  }
  return parts.join('\n')
}

export function getSnapshotCss(): Promise<string> {
  if (cachedCss != null) return Promise.resolve(cachedCss)
  if (!cssPromise) {
    cssPromise = collectStyles().then((css) => {
      cachedCss = css
      return css
    })
  }
  return cssPromise
}

/** Serialize the page to an SVG string for foreignObject canvas rendering. */
export function buildSnapshotSvg(
  width: number,
  height: number,
  css: string,
): string {
  const clone = document.body.cloneNode(true) as HTMLElement
  const liveCanvases = Array.from(document.querySelectorAll('canvas'))
  clone.querySelectorAll('canvas').forEach((canvas, index) => {
    const live = liveCanvases[index]
    if (!live) {
      canvas.remove()
      return
    }
    const image = document.createElement('img')
    image.src = live.toDataURL()
    // Vue scoped styles match on data-v-* attributes, so copy them all except the bitmap size.
    for (const { name, value } of Array.from(canvas.attributes)) {
      if (name !== 'width' && name !== 'height') image.setAttribute(name, value)
    }
    canvas.replaceWith(image)
  })

  const liveSelects = Array.from(document.querySelectorAll('select'))
  clone.querySelectorAll('select').forEach((select, index) => {
    const live = liveSelects[index]
    if (!live) return
    Array.from(select.options).forEach((option, optionIndex) => {
      option.toggleAttribute('selected', optionIndex === live.selectedIndex)
    })
  })

  const liveInputs = Array.from(document.querySelectorAll('input'))
  clone.querySelectorAll('input').forEach((input, index) => {
    const live = liveInputs[index]
    if (live) input.toggleAttribute('checked', live.checked)
  })

  clone
    .querySelectorAll(`script,${COMPARE_EXPORT_STYLE.snapshotRemoveSelector}`)
    .forEach((node) => node.remove())

  const overrides = `:root{${snapshotThemeCss()}}body{margin:0;width:${width}px;height:${height}px}.top-bar,.compare-events,.rail-dialog,.venue-heading-row{position:static!important}.rail-dialog{max-height:none!important;overflow:visible!important;display:flex!important}.rail-drawer-button,.rail-drawer-close{display:none!important}.event-list{max-height:none!important}`
  const serializer = new XMLSerializer()
  const style = document.createElement('style')
  style.textContent = `${css}\n${overrides}`
  const serializedStyle = serializer.serializeToString(style)
  const serializedBody = serializer.serializeToString(clone)
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><foreignObject width="100%" height="100%">${serializedStyle}${serializedBody}</foreignObject></svg>`
}
