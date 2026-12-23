# 003 – Uniform theme for comparison page and match depth

- Status: complete – 2026-12-23 (branch `spec/003-uniform-theme`, stacked on `spec/002-comparison-page`)
- Owner: human
- Executor: orchestrator with per-task subagents (`deepseek/deepseek-v4.1-flash-1214`)
- Zero code in this spec – pseudo code only.
- GitHub: epic #34, tasks #35–#39
- ADR: `docs/adr/0003-uniform-theme.md`

## Overall task

Make `/` (match depth visualizer) and `/compare` (comparison replay) read as one
application with one visual system:

- **Colors**: adopt the comparison page palette (`claude.html` light/dark palettes) as
  the single palette for both routes. Both routes follow `prefers-color-scheme` and share
  semantic color tokens (surface, rail, panel, text, muted, border/hairline, grid, accent,
  bid, ask, warning, series, A/B, timeline phases, venue colors).
- **Typography**: adopt the match-depth fonts everywhere – Archivo Variable for UI and
  display text (condensed stretch for titles) and JetBrains Mono Variable for numeric,
  data, and controls. Remove Merriweather and Bricolage Grotesque usage.
- **Structure**: adopt the match-depth shell for both routes – sticky left dossier rail
  (brand, match/outcome/venue context, events), bordered right instrument console with
  stacked hairline-separated sections, and a full-width notes band footer. Comparison page
  keeps every existing comparison feature and interaction while moving its controls and
  content into this structure.

Reference likes given by the human: colors of `/compare`, font of `/`, structure of `/`.

## Adjacent tasks (out of scope)

- No prep pipeline, parquet schema, processed data or metric/semantics changes.
- No ER diagram change (`docs/er-diagram.md` absent/unchanged).
- No new comparison features or route changes; `/` and `/compare` paths stay.
- No merge of any PR to `main`; PR stays open for human review.

## Design mapping (comparison -> shared theme)

- Single palette source: the two `claude.html` palettes already in `COMPARE_THEMES`
  (light and dark). Rename/alias as the shared theme palettes; keep all hex values in
  `shared/constants.ts`.
- Surface mapping for match-depth shell: `background = bg`, `rail = bg`, `panel = card`,
  `panel-raised = bg` / subtle tint, `panel-inset = bg`, `border/hairline = line`,
  `grid = grid`, `text/text-strong = fg`, `muted = mut`, `muted-dim` slightly dimmer.
  Accent, bid, ask, A, B, series 1–3, score text and `on-accent` come from the palette.
- Semantic tokens added for shared use: warning (`s3`), venue colors (derived from
  palette; aggregate = text-strong), timeline phases (comparison phase colors:
  pre/post grey, 1H green, HT yellow, 2H red, score stretches slate/teal/violet/amber,
  track/fill accent-aware), marker colors (goal, yellow card, red card), tints
  (selection, active venue, row hover, active row, warning row, chip).
- Typography tokens: Archivo Variable stack for body/display; JetBrains Mono Variable
  stack for mono/numeric/controls; keep match-depth sizes, weights, line heights,
  tracking, condensed stretch.
- Structure tokens: keep match-depth layout values – left pane `330px`, console inset
  `12px`, rail padding `18px`, rail section padding `16px`, radius `8px`/`5px`,
  border width `1px`, control height `2rem`, play button `2.75rem`, mobile stack at
  `900px`. Comparison shell reuses the same shell CSS classes and breakpoints.
- Both routes share one global theme controller: apply CSS custom properties on the
  document root at boot from `prefers-color-scheme`, update live when the system scheme
  changes, set `color-scheme` and a theme dataset attribute, and notify canvas/chart
  listeners.
- Charts/SVG/canvas use CSS variables (or resolve tokens at draw time) so both routes
  adapt to light and dark without duplicated hex values. Canvas components redraw on
  theme change.
- Export snapshot copies the active theme variables (palette and font vars) into the
  serialized SVG so exported video matches the live theme.

## Architecture

- `shared/constants.ts`: canonical shared palettes/tokens (colors, typography, spacing,
  layout, component layout), venue color token mapping, timeline/marker tokens, unified
  labels/constants; retire comparison-only font/theme-named duplicates where safe.
- `shared/theme.ts`: single theme mapper/controller (`applyTheme`, `prefersDarkScheme`,
  system-scheme subscription, theme-change event, snapshot variable list/exporter).
  `shared/compareTheme.ts` is retired; `ComparisonPage` no longer applies its own palette.
- `main.ts` / `App.vue`: apply theme before mount and subscribe to scheme changes globally
  for both routes; remove unused font imports.
- `style.css`: shared app shell classes (layout grid, rail, brand, rail sections, console,
  notes band, links) used by both routes; remove forced dark `color-scheme`.
- Match depth slices (`playback`, `timeline`, `venues`, `outcome-toggle`, `depth-chart`,
  `walk-charts`, `metrics-table`, `warnings`, `match-meta`, `game-select`, `App.vue`):
  consume semantic CSS variables / palette-aware token helpers for all colors; no
  hardcoded dark-only hex values in SVG attributes or scoped styles.
- Comparison page: same shell markup/classes as match depth.
  - Rail: brand header (comparison title, tagline, back link to `/`), outcome buttons with
    live mids, venue A/B selects, events list with "Yellows & subs" toggle.
  - Console: top control bar with play/pause, speed, event-zoom select, Full match,
    clock and export controls; timeline section (window slider + scrubber); order books
    section with controls + paired flush panels; optional heatmap pair; metric charts
    pair rows.
  - Footer: notes band with static note.
  - Comparison feature components (`compare-topbar`, `compare-events`, `compare-timeline`,
    `compare-books`, `compare-heatmap`, `compare-charts`, `compare-export`) restyled to
    match-depth typography, flush hairline-separated console sections and controls;
    all labels/data attributes/behaviour preserved.

## TODO list

Rules: every task ends in a human-verifiable state; function before theme; each task is
committed separately and its hash recorded. Subagents get fresh context per task.

- [x] **T1 – Shared theme foundation: palette, typography, layout tokens, global controller.**
  Make the comparison light/dark palette the single color source for both routes; map
  match-depth typography (Archivo + JetBrains Mono) and layout tokens into the shared CSS
  variables; apply theme globally at boot for both routes from `prefers-color-scheme` with
  live system-scheme updates and theme-change event; remove Merriweather/Bricolage imports;
  retire `compareTheme.ts`; update snapshot export variable list to include theme palette
  and font variables. Keep existing chart/component behavior working during the transition.
  Human verifier: `cd apps/web && bun run typecheck` passes; both `/` and `/compare` load
  Archivo/JetBrains Mono; changing system color scheme updates CSS variables on both
  routes; no compile errors or missing imports.
  Commit: 16e198a

- [x] **T2 – Match depth uses the shared palette in light and dark.**
  Replace hardcoded dark-only theme colors across all match-depth components, SVG charts,
  table, playback bands/markers, timeline, venue list/swatches, outcome toggle, warnings
  and drill chip with semantic CSS variables/tokens from T1. Map venue colors to the
  comparison palette venue tokens (aggregate outline uses text-strong). Ensure phases,
  markers, grids, axes, labels and tables remain legible in both light and dark schemes.
  Human verifier: `/` in light and dark shows the comparison palette; depth chart, walk
  charts, metrics table, playback timeline, outcome toggle, venue list and warnings are
  readable with no hardcoded navy/dark-only surfaces; game switch, outcome switch,
  playback, drill-down and venue toggle still work.
  Commit: 2e92d56

- [x] **T3 – Comparison page adopts the match-depth shell structure.**
  Extract/share the match-depth app shell classes and restructure `ComparisonPage`: sticky
  left rail with brand header (comparison title, tagline, back link), outcome selector with
  live mids, venue A/B selects, and events sidebar with minor toggle; right instrument
  console with control bar (play/pause, speed, event zoom, full match, clock, export),
  timeline section, books section, optional heatmap and charts; full-width notes footer.
  Preserve spacing/layout tokens and responsive stacking at the match-depth breakpoint.
  Keep every existing label, aria attribute, data attribute and interaction from spec 002.
  Human verifier: `/compare` visibly mirrors the `/` rail + console + footer structure;
  play/pause, speed, zoom, full match, outcome switch, venue A/B change, event click zoom,
  ladder toggle, depth range, heatmap toggles and export bar all still work.
  Commit: 2eb8b51

- [x] **T4 – Comparison components restyled to shared typography and section system.**
  Restyle comparison topbar/controls, events list, timeline, order book panels, heatmap,
  metric charts and export controls to match-depth typography (Archivo headings/UI,
  JetBrains Mono data/controls), flush hairline-separated console panels, control sizes
  and colors from shared tokens; use palette CSS variables for venue A/B, timeline
  phases/score stretches, chart series and heatmap canvas; redraw heatmap on theme change;
  remove remaining comparison-only font/color overrides.
  Human verifier: `/compare` and `/` share the same typographic scale, control styling and
  palette in both light and dark; order books, ladders, heatmap, timeline and charts stay
  legible; heatmap/chart colors match tokens; export controls remain usable.
  Commit: 9cb2102

- [x] **T5 – Verification pass, docs and final fixes.**
  Run typecheck and production build; browser verification with `agent-browser` on `/`
  and `/compare` in light and dark at desktop and ~800px/390px widths; check navigation
  links, no console errors, key interactions on both routes; update README and ADR/spec
  notes; verify ER diagram absent/unchanged; fix defects found.
  Human verifier: `cd apps/web && bun run typecheck && bun run build` pass; README mentions
  the unified theme; browser smoke and screenshots show consistent palette, typography and
  structure across both routes with no console errors or overflow.
  Commit: b54492e
  Verification evidence: typecheck and production build pass (only Archivo/JetBrains Mono
  font assets emitted); agent-browser checks on `/` and `/compare` in light/dark at
  1280×1000, 800×900 and 390×844 with zero horizontal overflow and no console errors;
  game/outcome/playback/drill-down/venue toggle and comparison playback/outcome/venue/
  event zoom/full match/ladder/depth range/heatmap/export controls verified; route links
  verified both directions; unused Bricolage/Merriweather font packages removed.

## Key constants / config

- **Palette (light)** – bg `#fafafa`, card `#ffffff`, fg `#18181b`, mut `#52525b`,
  line `#e4e4e7`, grid `#e5e7eb`, accent `#0f766e`, on-accent `#ffffff`,
  A `#0284c7`, B `#d97706`, bid `#0d9488`, ask `#e11d48`,
  series `#7c3aed` / `#65a30d` / `#ea580c`, score text `#ffffff`.
- **Palette (dark)** – bg `#18181b`, card `#27272a`, fg `#e4e4e7`, mut `#a1a1aa`,
  line `#3f3f46`, grid `#3f3f46`, accent `#2dd4bf`, on-accent `#0f172a`,
  A `#7dd3fc`, B `#fbbf24`, bid `#2dd4bf`, ask `#fb7185`,
  series `#c4b5fd` / `#a3e635` / `#fdba74`, score text `#ffffff`.
- **Muted-dim** `#71717a` (both modes, or palette-equivalent); **warning** = series 3.
- **Venue color mapping** (both modes use palette-derived values): polymarket = A,
  hyperliquid = bid, pascal = B, magicmarkets = ask, predictfun = series 1,
  sxbet = series 2, limitless = series 3, pred = muted, all = text-strong.
- **Timeline phases**: pre/post `#71717a`, 1st half `#22c55e`, half-time `#eab308`,
  2nd half `#ef4444`; score stretches `#64748b`, `#0d9488`, `#7c3aed`, `#b45309`;
  track light `#e4e4e7` / dark `#3f3f46`; fill = accent; markers: goal = text-strong,
  yellow `#eab308`, red = ask.
- **Typography**: Archivo Variable UI/display stack; JetBrains Mono Variable mono stack;
  sizes xs `0.6875rem`, sm `0.75rem`, md `0.8125rem`, base `0.875rem`, lg `0.9375rem`,
  xl `1.0625rem`, title `1.25rem`, brand `1.5rem`; weights 400/500/600/700; condensed
  stretch `88%`.
- **Layout**: left pane `330px`, console inset `12px`, rail padding `18px`, rail section
  padding `16px`, radius `8px`/`5px`, control height `2rem`, play button `2.75rem`,
  mobile shell stack breakpoint `900px`, comparison sub-grid stack breakpoint `767px`.
- **Theme controller**: root dataset theme mode `light | dark`; CSS custom properties
  applied on root; `themechange` window event dispatched after apply; system change
  listener via `matchMedia('(prefers-color-scheme: dark)')`.

## Notes and risks

- Branch is stacked on `spec/002-comparison-page` because `main` and
  `spec/001-soccer-depth-visualizer-v2` do not include all comparison code; PR targets
  `main` stacked on PR #33 and must not be merged by the agent.
- Changing shared CSS variables can temporarily break charts mid-refactor; keep tasks
  sequential and verify typecheck/screenshots after each task.
- SVG presentation attributes support CSS variables in modern Chromium/Firefox/Safari;
  canvas drawing must resolve computed CSS variables and listen for theme changes.
- Export snapshot uses `foreignObject`; missing CSS variables in its override list would
  make exported video fall back to wrong colors/fonts.
