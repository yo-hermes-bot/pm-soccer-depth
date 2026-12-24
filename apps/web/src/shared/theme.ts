import {
  LAYOUT,
  MOTION,
  PLAYBACK_LAYOUT,
  SPACING,
  TABLE_CHART,
  THEME_MUTED_DIM,
  THEME_PALETTES,
  TIMELINE_LAYOUT,
  TIMELINE_PHASE_COLORS,
  TIMELINE_SLIDER,
  TOP_BAR,
  TYPOGRAPHY,
  VENUE_LIST,
  WALK_CHART,
  WARNINGS,
  themeTints,
  themeVenueColors,
  type ThemeMode,
} from './constants'

/**
 * Map design tokens from shared/constants.ts to global CSS custom properties.
 * Components reference only the variables, so editing a constant restyles the app.
 */
export function themeCssVars(mode: ThemeMode): Record<string, string> {
  const palette = THEME_PALETTES[mode]
  const tints = themeTints(palette)
  const venueColors = themeVenueColors(palette)
  const vars: Record<string, string> = {
    '--color-bg': palette.bg,
    '--color-rail': palette.bg,
    '--color-panel': palette.card,
    '--color-panel-raised': palette.bg,
    '--color-panel-inset': palette.bg,
    '--color-text': palette.fg,
    '--color-text-strong': palette.fg,
    '--color-muted': palette.mut,
    '--color-muted-dim': THEME_MUTED_DIM,
    '--color-grid': palette.grid,
    '--color-border': palette.line,
    '--color-hairline': palette.line,
    '--color-bid': palette.bid,
    '--color-ask': palette.ask,
    '--color-accent': palette.acc,
    '--color-on-accent': palette.onacc,
    '--color-warning': palette.s3,
    '--color-a': palette.a,
    '--color-b': palette.b,
    '--color-score-text': palette.scoreText,
    '--color-chart-ask': palette.ask,
    '--color-chart-mid': palette.fg,
    '--color-chart-bid': palette.bid,
    '--color-series-1': palette.s1,
    '--color-series-2': palette.s2,
    '--color-series-3': palette.s3,
    '--compare-a': palette.a,
    '--compare-b': palette.b,
    '--compare-on-accent': palette.onacc,
    '--compare-score-text': palette.scoreText,

    '--tint-selection': tints.selection,
    '--tint-active-venue': tints.activeVenue,
    '--tint-row-hover': tints.rowHover,
    '--tint-active-row': tints.activeRow,
    '--tint-warning-row': tints.warningRow,
    '--tint-chip': tints.chip,

    '--timeline-phase-pre': TIMELINE_PHASE_COLORS.pre,
    '--timeline-phase-first-half': TIMELINE_PHASE_COLORS.firstHalf,
    '--timeline-phase-half-time': TIMELINE_PHASE_COLORS.halfTime,
    '--timeline-phase-second-half': TIMELINE_PHASE_COLORS.secondHalf,
    '--timeline-phase-post': TIMELINE_PHASE_COLORS.post,
    '--timeline-score-draw': TIMELINE_PHASE_COLORS.score.draw,
    '--timeline-score-home': TIMELINE_PHASE_COLORS.score.home,
    '--timeline-score-away': TIMELINE_PHASE_COLORS.score.away,
    '--timeline-track':
      mode === 'dark'
        ? TIMELINE_PHASE_COLORS.trackDark
        : TIMELINE_PHASE_COLORS.trackLight,
    '--timeline-fill': palette.acc,

    '--marker-goal': palette.fg,
    '--marker-yellow': TIMELINE_PHASE_COLORS.markerYellow,
    '--marker-red': palette.ask,
    '--marker-other': palette.mut,

    '--font-family': TYPOGRAPHY.fontFamily,
    '--font-heading': TYPOGRAPHY.fontFamily,
    '--font-mono': TYPOGRAPHY.fontFamilyMono,
    '--font-root': TYPOGRAPHY.rootFontSize,
    '--font-stretch-condensed': TYPOGRAPHY.stretch.condensed,
    '--font-stretch-normal': TYPOGRAPHY.stretch.normal,
    '--font-xs': TYPOGRAPHY.sizes.xs,
    '--font-sm': TYPOGRAPHY.sizes.sm,
    '--font-md': TYPOGRAPHY.sizes.md,
    '--font-base': TYPOGRAPHY.sizes.base,
    '--font-lg': TYPOGRAPHY.sizes.lg,
    '--font-xl': TYPOGRAPHY.sizes.xl,
    '--font-title': TYPOGRAPHY.sizes.title,
    '--font-brand': TYPOGRAPHY.sizes.brand,
    '--font-score': TYPOGRAPHY.sizes.score,
    '--font-clock': TYPOGRAPHY.sizes.clock,
    '--font-mid': TYPOGRAPHY.sizes.mid,
    '--font-readout': TYPOGRAPHY.sizes.readout,
    '--weight-normal': String(TYPOGRAPHY.weights.normal),
    '--weight-medium': String(TYPOGRAPHY.weights.medium),
    '--weight-semibold': String(TYPOGRAPHY.weights.semibold),
    '--weight-bold': String(TYPOGRAPHY.weights.bold),
    '--leading-tight': String(TYPOGRAPHY.lineHeights.tight),
    '--leading-snug': String(TYPOGRAPHY.lineHeights.snug),
    '--leading-normal': String(TYPOGRAPHY.lineHeights.normal),
    '--tracking-tight': TYPOGRAPHY.letterSpacing.tight,
    '--tracking-normal': TYPOGRAPHY.letterSpacing.normal,
    '--tracking-wide': TYPOGRAPHY.letterSpacing.wide,
    '--tracking-wider': TYPOGRAPHY.letterSpacing.wider,

    '--space-3xs': SPACING['3xs'],
    '--space-2xs': SPACING['2xs'],
    '--space-xs': SPACING.xs,
    '--space-sm': SPACING.sm,
    '--space-md': SPACING.md,
    '--space-lg': SPACING.lg,
    '--space-xl': SPACING.xl,
    '--space-2xl': SPACING['2xl'],
    '--space-3xl': SPACING['3xl'],

    '--motion-fast': MOTION.fast,
    '--motion-reduced': MOTION.reduced,

    '--left-pane-width': LAYOUT.leftPaneWidth,
    '--console-inset': LAYOUT.consoleInset,
    '--rail-padding-x': LAYOUT.railPaddingX,
    '--rail-padding-y': LAYOUT.railPaddingY,
    '--rail-section-padding-y': LAYOUT.railSectionPaddingY,
    '--brand-tagline-max-width': LAYOUT.brandTaglineMaxWidth,
    '--notes-padding-x': LAYOUT.notesPaddingX,
    '--notes-padding-y': LAYOUT.notesPaddingY,
    '--pane-gap': LAYOUT.paneGap,
    '--pane-padding': LAYOUT.panePadding,
    '--radius': LAYOUT.radius,
    '--radius-sm': LAYOUT.radiusSm,
    '--radius-xs': LAYOUT.radiusXs,
    '--radius-pill': LAYOUT.radiusPill,
    '--border-width': LAYOUT.borderWidth,
    '--hairline-width': LAYOUT.hairlineWidth,
    '--accent-bar-width': LAYOUT.accentBarWidth,
    '--control-height': LAYOUT.controlHeight,
    '--play-button-size': LAYOUT.playButtonSize,
    '--swatch-size': LAYOUT.swatchSize,
    '--swatch-border-width': LAYOUT.swatchBorderWidth,
    '--focus-outline-width': LAYOUT.focusOutlineWidth,
    '--focus-outline-offset': LAYOUT.focusOutlineOffset,
    '--disabled-opacity': String(LAYOUT.disabledOpacity),
    '--sr-only-size': LAYOUT.srOnlySize,

    '--playback-padding': PLAYBACK_LAYOUT.padding,
    '--playback-gap': PLAYBACK_LAYOUT.gap,
    '--playback-marker-lane-height': PLAYBACK_LAYOUT.markerLaneHeight,
    '--playback-track-lane-height': PLAYBACK_LAYOUT.trackLaneHeight,
    '--playback-band-top': PLAYBACK_LAYOUT.phaseBandTop,
    '--playback-band-height': PLAYBACK_LAYOUT.phaseBandHeight,
    '--playback-phase-label-lane-height': PLAYBACK_LAYOUT.phaseLabelLaneHeight,
    '--playback-goal-size': PLAYBACK_LAYOUT.goalMarkerSize,
    '--playback-goal-top': PLAYBACK_LAYOUT.goalMarkerTop,
    '--playback-card-width': PLAYBACK_LAYOUT.cardMarkerWidth,
    '--playback-card-height': PLAYBACK_LAYOUT.cardMarkerHeight,
    '--playback-marker-radius': PLAYBACK_LAYOUT.markerRadius,
    '--playback-thumb-size': PLAYBACK_LAYOUT.thumbSize,
    '--playback-thumb-border-width': PLAYBACK_LAYOUT.thumbBorderWidth,
    '--playback-phase-padding': PLAYBACK_LAYOUT.phaseMarkerPadding,
    '--playback-clock-min-width': PLAYBACK_LAYOUT.clockMinWidth,
    '--playback-clock-gap': PLAYBACK_LAYOUT.clockGap,
    '--playback-drill-max-width': PLAYBACK_LAYOUT.drillChipMaxWidth,

    '--timeline-slider-bubble-lane-height': TIMELINE_SLIDER.bubbleLaneHeight,
    '--timeline-slider-band-label-lane-height': TIMELINE_SLIDER.bandLabelLaneHeight,
    '--timeline-slider-score-lane-height': TIMELINE_SLIDER.scoreLaneHeight,
    '--timeline-slider-sticky-z-index': String(TIMELINE_SLIDER.stickyZIndex),

    '--top-bar-height': TOP_BAR.height,
    '--top-bar-padding-x': TOP_BAR.paddingX,
    '--top-bar-padding-y': TOP_BAR.paddingY,
    '--top-bar-gap': TOP_BAR.gap,
    '--top-bar-game-max-width': TOP_BAR.gameMaxWidth,
    '--top-bar-outcome-max-width': TOP_BAR.outcomeButtonMaxWidth,
    '--top-bar-drill-lane-height': TOP_BAR.drillLaneHeight,

    '--timeline-max-height': TIMELINE_LAYOUT.maxHeight,
    '--timeline-minute-width': TIMELINE_LAYOUT.minuteWidth,
    '--timeline-tick-size': TIMELINE_LAYOUT.tickSize,
    '--timeline-tick-radius': TIMELINE_LAYOUT.tickRadius,
    '--timeline-active-bar-width': TIMELINE_LAYOUT.activeBarWidth,
    '--timeline-row-padding': TIMELINE_LAYOUT.rowPadding,
    '--timeline-row-gap': TIMELINE_LAYOUT.rowGap,
    '--timeline-summary-padding': TIMELINE_LAYOUT.summaryPadding,

    '--venue-swatch-width': VENUE_LIST.swatchWidth,
    '--venue-swatch-height': VENUE_LIST.swatchHeight,
    '--venue-badge-padding': VENUE_LIST.badgePadding,
    '--venue-handle-tracking': VENUE_LIST.handleLetterSpacing,
    '--venue-row-padding': VENUE_LIST.rowPadding,
    '--venue-row-gap': VENUE_LIST.rowGap,

    '--warnings-font-size': WARNINGS.fontSize,
    '--warnings-rule-width': WARNINGS.itemRuleWidth,
    '--warnings-item-padding-left': WARNINGS.itemPaddingLeft,
    '--warnings-row-gap': WARNINGS.rowGap,
    '--warnings-column-gap': WARNINGS.columnGap,

    '--walk-header-padding': WALK_CHART.headerPadding,
    '--walk-body-gap': WALK_CHART.bodyGap,
    '--table-max-height': TABLE_CHART.maxHeight,
    '--table-cell-padding': TABLE_CHART.cellPadding,
    '--table-font-size': TABLE_CHART.fontSize,
    '--table-header-font-size': TABLE_CHART.headerFontSize,
    '--table-sticky-venue-width': TABLE_CHART.stickyFirstColumnWidth,
    '--table-sticky-second-row-top': TABLE_CHART.stickyHeaderSecondRowTop,
    '--table-row-hover': TABLE_CHART.rowHoverBackground,
    '--table-header-bg': TABLE_CHART.headerBackground,
    '--table-aggregate-bg': TABLE_CHART.aggregateBackground,
    '--table-line-color': TABLE_CHART.lineColor,
  }
  for (const [slug, color] of Object.entries(venueColors)) {
    vars[`--venue-${slug}`] = color
  }
  return vars
}

export function applyTheme(
  mode: ThemeMode,
  root: HTMLElement = document.documentElement,
): void {
  for (const [name, value] of Object.entries(themeCssVars(mode))) {
    root.style.setProperty(name, value)
  }
  root.style.colorScheme = mode
  root.dataset.theme = mode
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent<ThemeMode>('themechange', { detail: mode }))
  }
}

export function prefersDarkScheme(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches
  )
}

/** Apply theme changes whenever the system light/dark preference changes. */
export function subscribeSystemTheme(
  root: HTMLElement = document.documentElement,
): () => void {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return () => {}
  }
  const media = window.matchMedia('(prefers-color-scheme: dark)')
  const onChange = (): void => {
    applyTheme(media.matches ? 'dark' : 'light', root)
  }
  media.addEventListener('change', onChange)
  return () => media.removeEventListener('change', onChange)
}

export const SNAPSHOT_THEME_VARS: readonly string[] = Object.keys(
  themeCssVars('light'),
)

/** Serialize the active theme variables for foreignObject snapshot overrides. */
export function snapshotThemeCss(
  root: HTMLElement = document.documentElement,
): string {
  const computed = getComputedStyle(root)
  return SNAPSHOT_THEME_VARS.map(
    (name) => `${name}:${computed.getPropertyValue(name).trim()}`,
  ).join(';')
}
