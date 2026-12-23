import {
  COMPARE_FONTS,
  COMPARE_THEMES,
  type CompareThemeMode,
} from './constants'

export type CompareCssVars = Record<string, string>

/** Map the claude.html palette for the active color scheme onto app CSS variables. */
export function compareThemeCssVars(mode: CompareThemeMode): CompareCssVars {
  const t = COMPARE_THEMES[mode]
  return {
    '--color-bg': t.bg,
    '--color-rail': t.bg,
    '--color-panel': t.card,
    '--color-panel-raised': t.bg,
    '--color-panel-inset': t.bg,
    '--color-text': t.fg,
    '--color-text-strong': t.fg,
    '--color-muted': t.mut,
    '--color-muted-dim': t.mut,
    '--color-grid': t.grid,
    '--color-border': t.line,
    '--color-hairline': t.line,
    '--color-bid': t.bid,
    '--color-ask': t.ask,
    '--color-accent': t.acc,
    '--color-warning': t.s3,
    '--color-chart-ask': t.ask,
    '--color-chart-mid': t.fg,
    '--color-chart-bid': t.bid,
    '--color-series-1': t.s1,
    '--color-series-2': t.s2,
    '--color-series-3': t.s3,
    '--compare-a': t.a,
    '--compare-b': t.b,
    '--compare-on-accent': t.onacc,
    '--compare-score-text': t.scoreText,
    '--tint-selection': `color-mix(in srgb, ${t.acc} 35%, transparent)`,
    '--tint-active-venue': `color-mix(in srgb, ${t.bid} 14%, transparent)`,
    '--tint-row-hover': `color-mix(in srgb, ${t.fg} 4%, transparent)`,
    '--tint-active-row': `color-mix(in srgb, ${t.acc} 11%, transparent)`,
    '--tint-warning-row': `color-mix(in srgb, ${t.s3} 9%, transparent)`,
    '--font-family': COMPARE_FONTS.body,
    '--font-heading': COMPARE_FONTS.heading,
    '--font-mono': COMPARE_FONTS.mono,
    '--radius': '0.75rem',
    '--radius-sm': '0.5rem',
  }
}

export function prefersDarkScheme(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches
  )
}

export function applyCompareTheme(
  mode: CompareThemeMode,
  root: HTMLElement = document.documentElement,
): void {
  for (const [name, value] of Object.entries(compareThemeCssVars(mode))) {
    root.style.setProperty(name, value)
  }
  root.style.colorScheme = mode
  root.dataset.compareTheme = mode
}
