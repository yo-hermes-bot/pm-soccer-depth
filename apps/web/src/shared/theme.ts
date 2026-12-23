import { LAYOUT, SPACING, THEME_COLORS, THEME_TINTS, TYPOGRAPHY } from './constants'

/**
 * Map design tokens from shared/constants.ts to global CSS custom properties.
 * Components reference only the variables, so editing a constant restyles the app.
 */
export function themeCssVars(): Record<string, string> {
  return {
    '--color-bg': THEME_COLORS.background,
    '--color-panel': THEME_COLORS.panel,
    '--color-panel-raised': THEME_COLORS.panelRaised,
    '--color-text': THEME_COLORS.text,
    '--color-muted': THEME_COLORS.muted,
    '--color-grid': THEME_COLORS.grid,
    '--color-border': THEME_COLORS.border,
    '--color-bid': THEME_COLORS.bid,
    '--color-ask': THEME_COLORS.ask,
    '--color-accent': THEME_COLORS.accent,
    '--color-warning': THEME_COLORS.warning,
    '--tint-selection': THEME_TINTS.selection,
    '--tint-active-venue': THEME_TINTS.activeVenue,

    '--font-family': TYPOGRAPHY.fontFamily,
    '--font-mono': TYPOGRAPHY.fontFamilyMono,
    '--font-root': TYPOGRAPHY.rootFontSize,
    '--font-xs': TYPOGRAPHY.sizes.xs,
    '--font-sm': TYPOGRAPHY.sizes.sm,
    '--font-md': TYPOGRAPHY.sizes.md,
    '--font-base': TYPOGRAPHY.sizes.base,
    '--font-lg': TYPOGRAPHY.sizes.lg,
    '--font-xl': TYPOGRAPHY.sizes.xl,
    '--font-title': TYPOGRAPHY.sizes.title,
    '--weight-normal': String(TYPOGRAPHY.weights.normal),
    '--weight-medium': String(TYPOGRAPHY.weights.medium),
    '--weight-semibold': String(TYPOGRAPHY.weights.semibold),
    '--leading-tight': String(TYPOGRAPHY.lineHeights.tight),
    '--leading-snug': String(TYPOGRAPHY.lineHeights.snug),
    '--leading-normal': String(TYPOGRAPHY.lineHeights.normal),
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

    '--left-pane-width': LAYOUT.leftPaneWidth,
    '--pane-gap': LAYOUT.paneGap,
    '--pane-padding': LAYOUT.panePadding,
    '--radius': LAYOUT.radius,
    '--radius-sm': LAYOUT.radiusSm,
    '--radius-xs': LAYOUT.radiusXs,
    '--radius-pill': LAYOUT.radiusPill,
    '--border-width': LAYOUT.borderWidth,
    '--control-height': LAYOUT.controlHeight,
    '--play-button-size': LAYOUT.playButtonSize,
    '--focus-outline-width': LAYOUT.focusOutlineWidth,
    '--focus-outline-offset': LAYOUT.focusOutlineOffset,
  }
}

export function applyThemeVars(root: HTMLElement): void {
  for (const [name, value] of Object.entries(themeCssVars())) {
    root.style.setProperty(name, value)
  }
}
