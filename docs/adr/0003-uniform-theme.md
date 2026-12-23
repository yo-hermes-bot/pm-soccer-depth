# ADR 0003 – Uniform theme across match depth and comparison replay

- Status: accepted
- Date: 2026-12-23
- Branch: `spec/003-uniform-theme` (stacked on `spec/002-comparison-page`)
- Related spec: `spec/003-uniform-theme.md`
- Supersedes: theme portions of ADR 0001 (section 2 typography/palette) and ADR 0002
  (section 3 visual system)

## Context

Two routes live in `apps/web`: `/` (match depth visualizer, spec 001) and `/compare`
(comparison replay page, spec 002). They currently use different design systems:

- `/` is dark-only navy (`#0B0E14` family), Archivo + JetBrains Mono, and a sticky
  dossier rail + bordered instrument console + notes footer.
- `/compare` follows light/dark via `prefers-color-scheme`, uses the `claude.html`
  palette (teal accent, sky/amber A/B, rose/teal bid/ask, zinc surfaces), Merriweather +
  Bricolage Grotesque, and a full-width single-column card layout.

The human asked for a uniform theme combining: colors of the comparison page, font of
match depth, structure of match depth.

## Decisions

### 1. One palette, one typography, one structure

- **Colors**: the comparison page `claude.html` light and dark palettes become the
  canonical palette for both routes. A single shared palette exports semantic tokens
  (background, rail, panel/raised/inset, text/muted, border/hairline, grid, accent,
  on-accent, bid, ask, warning, series 1–3, A/B, score text, tints), plus palette-derived
  venue colors and timeline/marker tokens.
- **Typography**: match-depth fonts become the only app fonts: Archivo Variable for
  UI/display (condensed stretch for titles) and JetBrains Mono Variable for numeric,
  data and controls. Merriweather and Bricolage Grotesque imports are removed.
- **Structure**: match-depth shell is shared by both routes: sticky left dossier rail
  (brand header, context sections divided by hairlines, rail actions), bordered right
  instrument console with hairline-separated sections, and full-width notes band.
  Shell layout values are kept from match depth: 330px rail, 12px console inset, 8px/5px
  radii, 1px borders, 2rem controls, 900px responsive stack. Shared shell CSS lives in
  `style.css` so the two routes cannot drift.

### 2. Single theme controller

- `shared/theme.ts` owns `applyTheme(mode)`, palette → CSS custom property mapping,
  `prefersDarkScheme()`, system-scheme subscription and a `themechange` window event for
  canvas redraws. Theme mode is applied on `<html>` via inline custom properties,
  `color-scheme`, and `dataset.theme`.
- `main.ts` applies the initial theme before mount; `App.vue` subscribes to
  `prefers-color-scheme` changes for both routes. `ComparisonPage` no longer applies its
  own theme; `shared/compareTheme.ts` is retired.
- Charts/rendered SVG attributes use CSS variables so palette switches do not require
  duplicating palette values in TS; canvas components resolve computed custom properties
  and redraw on `themechange`.
- Export snapshot includes the active palette and font custom properties in its
  `foreignObject` override block so exported frames match the live theme.

### 3. Comparison page mapping into the match-depth structure

- Rail: brand header (comparison title, tagline, back link to `/`); outcome buttons with
  live mids; venue A/B selects; events list with "Yellows & subs" toggle.
- Console: control bar (play/pause, speed, event-zoom select, Full match, clock, export
  controls); timeline (window slider + scrubber); order books (controls + paired flush
  panels); optional heatmap pair; paired metric chart rows. Panels inside the console
  are flush with hairline dividers (matching match-depth walk-chart/table grid) rather
  than nested rounded cards.
- Footer: notes band with static note.
- All spec 002 behavior, labels, aria/data hooks and slice responsibilities are preserved;
  feature slices may be rearranged (e.g. rail controls split from the console control bar)
  but no feature is dropped.

### 4. Branching and review

- `main` does not yet contain `apps/web`; this branch is stacked on
  `spec/002-comparison-page` (itself stacked on `spec/001-soccer-depth-visualizer-v2`).
  PR targets `main`, stacked on PR #33, and is not merged by the agent.

## Flows

```
app boot (main.ts)
  -> applyTheme(prefersDarkScheme() ? dark : light)
  -> CSS custom properties on :root (palette + tints + timeline + venues + typography + layout)
  -> App.vue subscribes to matchMedia(prefers-color-scheme: dark) changes
  -> applyTheme(next mode) + dispatch themechange
  -> CSS-driven surfaces/SVG update; canvas listeners redraw
  -> snapshot export copies active theme vars into foreignObject overrides
```

## Verification

- `cd apps/web && bun run typecheck && bun run build`.
- `agent-browser` screenshots and interaction smoke on `/` and `/compare` in light and
  dark schemes, desktop and narrow widths; no console errors; navigation between routes
  works.
- Manual checks: match depth playback, game switch, outcome switch, drill-down, venue
  toggles; comparison playback, outcome switch, venue A/B, event zoom, ladder/depth
  range, heatmap, charts, export bar.

## Consequences / open risks

- Stacked PR contains spec 001/002 commits while base is `main`.
- CSS variables in SVG presentation attributes require modern browsers; the app already
  targets current Chrome/Firefox/Safari.
- Export snapshot must keep its copied CSS variable list in sync with theme tokens used
  by the comparison page; `theme.ts` exposes a canonical list for this.
- Removing Merriweather/Bricolage font packages may change lockfile; unused font packages
  can be removed once no imports remain.
