# 005 – Unified persistent timeline slider

- Status: implemented and verified – 2026-12-23 (branch `spec/005-unified-timeline-slider`, stacked on `spec/004-comparison-game-selector`; T3 pending commit)
- Owner: human
- Executor: orchestrator with per-task subagents (`deepseek/deepseek-v4.1-flash-1214`)
- Zero code in this spec – pseudo code only.
- GitHub: epic #45, tasks #46–#48
- ADR: `docs/adr/0005-unified-timeline-slider.md`

## Overall task

Give match depth (`/`) and comparison (`/compare`) one shared timeline slider
component with one visual language, persisted at the top of each page:

- **One component**: extract the playback/timeline scrubber out of both pages into a
  single shared component (`apps/web/src/shared/TimelineSlider.vue`) plus shared
  timeline types/helpers (`apps/web/src/shared/timeline.ts`).
- **Visual style**: combine the two human likes:
  1. **Bar from match depth** – thick phase-colored band bar (pre grey, 1st half
     green, half-time yellow striped, 2nd half red, post grey), event marker lane
     above (goal dots, yellow/red card bars, other event icons), native range thumb,
     and phase marker labels below (KO / HT / 2H / FT).
  2. **Seconds from comparison** – seconds clock readout formatted with the
     comparison `formatClock` convention (`m:ss`, `KO−m:ss`, `45+...`, `HT m:ss`,
     `FT+m:ss`), shown as a playhead clock bubble above the bar and as the main clock
     on both pages.
- **Persist at top of each page**: the shared slider lives in a sticky top dock in
  the right console on both routes so it stays visible while scrolling the page
  (match depth playback section sticky; comparison timeline section sticky). Ensure
  the right-pane clipping does not break `position: sticky`.
- Preserve all existing behavior and accessibility:
  - Match depth: play/pause, speed, scrub, Space toggle, event-marker drill-down
    (goals/cards, active state), phase-marker seek, drill window range, outcome
    toggle, clock period, charts/tables tracking.
  - Comparison: play/pause, speed, event zoom select, Full match, window range
    slider, scrubber seek/keyboard (arrows ±1 s, Shift+arrows ±60 s), phase bands,
    score stretches/labels, event markers, sync with books/heatmap/charts/export.
- Comparison's two-handle WindowSlider is restyled to the same visual language
  (track thickness/radius, phase-band backdrop, pill/thumb handles, seconds labels)
  while keeping its window selection behavior and minimum span guard.

## Adjacent tasks (out of scope)

- No prep pipeline, parquet, meta, processed-data, or metric/semantics changes.
- No route changes (`/` and `/compare` stay), no new router dependency.
- No new chart/feature beyond the shared slider; no change to export format.
- No ER diagram change (`docs/er-diagram.md` absent/unchanged).
- No merge of any PR to `main`; PR stays open for human review.

## Design

### Shared component contract

`shared/TimelineSlider.vue` is presentational and store-agnostic; pages own state
and pass data/events in.

- Props (pseudo):
  - `value` (number, current second), `min` (number), `max` (number),
    `step` (number, default 1), `disabled` (boolean)
  - `clockText` (string, seconds readout from `formatClock`)
  - `ariaLabel`, `ariaValueText`
  - `phaseBands`: list of `{ key, label, from, to, color, striped? }` in match seconds
  - `markers`: list of `{ key, tSec, shape: 'goal' | 'card' | 'icon', color?,
    icon?, title, active?, interactive? }`
  - `phaseMarkers`: list of `{ key, tSec, short, label }` (KO/HT/2H/FT clickable)
  - optional `bandLabels`: boolean using `phaseBands[].label` in a truncated label
    lane (comparison descriptive phase labels)
  - optional `scoreStretches`: list of `{ key, from, to, color, label }`
    (comparison score lane: `0–0`, `1–0`, ...)
- Emits (pseudo):
  - `input` with clamped second from the native range input
  - `scrub-start` on pointerdown (match depth pauses playback; comparison may ignore)
  - `marker-click` with marker (match depth drill-down; non-interactive markers do
    not emit)
  - `phase-seek` with second (phase marker button click)
- Rendering layers (top to bottom, all positioned as percentages of `[min, max]`,
  clipping bands/stretches/markers to the active range):
  1. clock bubble lane – `clockText` bubble pinned above the playhead thumb
  2. marker lane – goal dot / card bar / event icon, active outline when active
  3. track lane – phase band bar segments (half-time striped), then an overlaid
     native `input[type=range]` with transparent track and custom thumb; focus
     outline on `:focus-visible`
  4. phase marker lane – clickable KO/HT/2H/FT labels from `phaseMarkers`
  5. optional band-label lane – clipped/truncated phase segment labels
  6. optional score-stretch lane – colored score bars with centered labels
- Keyboard: native range handles ArrowLeft/ArrowRight (±1 step) and Home/End;
  component intercepts Shift+ArrowLeft/Right to emit ±60 s clamped. Space bar
  playback toggle remains a page-level window listener; range input is not excluded
  from Space toggle (existing match-depth behavior).
- Styling tokens only: reuse existing CSS variables (`--timeline-phase-*`,
  `--timeline-track`, `--timeline-fill`, `--color-on-accent`, `--color-muted`,
  `--color-text-strong`, `--playback-*` layout dimensions, `--radius-*`, spacing,
  motion). No new hardcoded palette hex values.

### Match depth adoption

- `Playback.vue` keeps play button, speed select, match clock, drill chip, outcome
  toggle, Space key handler and band/marker data computation.
- Replace the inline slider markup/styles with `TimelineSlider`, passing:
  - phase bands from playback phases/range with `PLAYBACK_COLORS` band tokens and
    half-time striped flag, clipped to `[playback.rangeStart, playback.rangeEnd]`
  - goal/card markers from `meta.events`, clickable to `filters.toggleDrill`
  - KO/HT/2H/FT phase markers seeking via `playback.pause/seek`
  - `clockText` from shared `formatClock` seconds formatting
- Big match clock primary text switches to the shared `formatClock` seconds string
  (e.g. `KO−30:00`, `0:00`, `45+1:00`, `HT 1:30`, `FT+2:00`), keeping the period
  label (`Pre`, `1H`, `HT`, `2H`, `FT`) as secondary text.
- Make the playback section sticky at the top of the right console
  (`top: 0`, background panel, hairline border, stacking above charts) and fix
  right-pane overflow so sticky works; verify on desktop and mobile layout.
- Keep marker drill-down, phase seek, scrub pause, disabled states, aria labels and
  existing data/class hooks used by `agent-browser` checks.

### Comparison adoption

- `CompareTimeline.vue` / `ScrubberTimeline.vue` render the shared
  `TimelineSlider` for the playback scrubber instead of the bespoke markup/styles:
  - phase bands from comparison phase data (`getPhaseBands`) with shared phase
    colors, clipped to current window `[windowStart, windowEnd]`
  - event markers from `getCompareEvents` (goals -> goal dot, yellow/red cards ->
    card bars, other icons -> icon marker), clipped to window
  - phase markers derived from phase times (KO/HT/2H/FT) that seek within window
  - score stretches from `getScoreStretches` in the optional score lane with
    `showLabel`/truncation like current behavior
  - `clockText` = existing `store.clockText` (seconds `formatClock` format)
  - preserve aria labels (`COMPARE_TIMELINE_LABELS.scrubberAria` / value) and
    keyboard ±1 / Shift±60 s; clicking/dragging seeks via `store.seek`
- Make the comparison timeline section sticky at top of the right console so the
  shared slider persists while scrolling; verify books/heatmap/charts/export still
  render and scroll correctly and the sticky bar does not cover content at top.
- Restyle `WindowSlider.vue` to the same visual language: use the phase-band bar as
  its track backdrop (full match phases), thick pill track radius, match-depth-style
  thumb handles for range start/end, keep the seconds window label
  (`formatClock` start → end) and all existing pointer/keyboard/min-span behavior.
  Keep `WindowSlider` a separate range control (not merged into playhead state).
- Keep both games (Liverpool vs Tottenham default, Man City vs Hull deep link) and
  all spec 002/003/004 behaviors working; no changes to stores except any shared
  helper/constants needed.

### Constants / labels

- New shared timeline helper/types module: `apps/web/src/shared/timeline.ts`.
- Existing label sets stay in `shared/constants.ts`; add a small
  `TIMELINE_SLIDER` layout/label block only if needed for the new lanes (reuse
  `PLAYBACK_LAYOUT` / existing timeline tokens where possible). New CSS variables
  must be mapped in `shared/theme.ts` if any are added.
- Clock formatting: single source `formatClock` in `shared/compare.ts` (seconds
  `m:ss` with match phase prefixes), used by both pages and `clockText` props.
- Sticky top behavior: playback/timeline dock sticky at `top: 0` inside right pane;
  right-pane overflow must not create a scroll container that traps sticky (use
  `overflow: clip` or equivalent, verify in browser).

## Architecture

```
match depth store (playback/filters/game)
  -> Playback.vue builds bands, markers, phase markers, clockText
  -> TimelineSlider.vue (shared) -> emits input / scrub-start / marker-click / phase-seek
  -> playback.scrub / filters.toggleDrill / playback.seek

compare store (compare)
  -> ScrubberTimeline.vue builds bands, markers, stretches, phase markers, clockText
  -> TimelineSlider.vue (shared) -> emits input / scrub-start / phase-seek
  -> store.seek (window range unchanged)

TimelineSlider.vue
  -> shared/timeline.ts types + clipping/position helpers
  -> shared CSS tokens (phase colors, track/fill, markers, playback layout, clock)
  -> sticky top dock styles shared/per-page (right-pane sticky)
```

## TODO list

Rules: every task ends in a human-verifiable state; function before theme; each task
is committed separately and its hash recorded. Subagents get fresh context per task
and do not commit; orchestrator reviews, verifies and commits. Do not stop past a
task without human permission unless executing the active spec directive.

- [x] **T1 – Shared TimelineSlider component and match depth adoption.** (#46)
  Create `shared/TimelineSlider.vue` + `shared/timeline.ts` (types/clipping helpers)
  implementing the unified bar + seconds bubble + marker/phase/optional band-label/
  score lanes with all emits/keyboard behavior; integrate into `Playback.vue`
  replacing inline slider markup/styles, switch main match clock to shared
  `formatClock` seconds + period, make playback sticky at top of right console and
  fix right-pane overflow; preserve play/speed/scrub/Space/drill markers/phase seek/
  drill range/outcome toggle/aria hooks; typecheck.
  Human verifier: `cd apps/web && bun run typecheck` passes; `/` shows the shared
  phase-colored bar with goal/card markers, KO/HT/2H/FT labels, seconds bubble and
  seconds big clock; play/pause, speed, drag scrub, Space, clicking a goal/card
  marker (drill-down active state), phase marker seek, and outcome toggle all work;
  the bar stays pinned at the top while scrolling; no console errors; light/dark
  legible.
  Commit: 6e03d93
- [x] **T2 – Comparison adoption of shared slider and persistent top dock.** (#47)
  Integrate `TimelineSlider` into `CompareTimeline`/`ScrubberTimeline` preserving
  window range, score stretches/labels, event markers, phase markers, seconds
  bubble/clock, keyboard ±1 / Shift±60, aria labels and seek behavior; restyle
  `WindowSlider` to the same track/handle/phase-band visual language with seconds
  label and min-span behavior; make comparison timeline sticky at top of right
  console; verify both games/outcomes/window selection and scrolling; typecheck.
  Human verifier: `cd apps/web && bun run typecheck` passes; `/compare` shows the
  same bar style + seconds bubble on both Liverpool and Man City; window range
  handles still narrow/expand the window and pause playback, scrubber click/drag/
  keyboard seeks, score stretches/phase labels/event markers show in the shared
  component, play/speed/zoom/full/event-zoom work; timeline stays pinned at top
  while scrolling; no console errors; light/dark legible.
  Commit: 2ba6343
- [x] **T3 – Verification, docs and browser smoke.** (#48)
  Run typecheck and production build; `agent-browser` smoke on `/` and `/compare`
  (both games, light and dark, desktop and narrow widths) checking shared slider
  visuals, sticky top behavior, all interactions, console errors and overflow;
  update README + spec/ADR status/verification notes; confirm ER diagram unchanged/
  absent; fix defects found.
  Human verifier: `cd apps/web && bun run typecheck && bun run build` pass; browser
  evidence shows both routes share the same styled persistent slider at the top
  with working interactions and no console errors; README/spec/ADR updated.
  Verification notes: `bun run typecheck` and `bun run build` pass after the T3
  responsive fix. `agent-browser` smoke at 1440×900 and 390×844, light and dark:
  `/` shared bar/markers/phase labels/seconds bubble, play/pause, speed, scrub,
  Space (including range input focus), arrows ±1 / Shift±60 / Home, marker
  drill-down toggle, phase seek, outcome toggle; `/compare` on Liverpool vs
  Tottenham and Man City vs Hull deep link, shared bar/markers/score stretches/
  band labels, window keyboard ±60 and pointer drag with min-span, scrubber
  keyboard/seek, play/speed/event zoom/Full match, books/heatmap/charts/export
  render; both routes sticky at `top: 0` while scrolling, zero horizontal
  overflow, no console/page errors. Defects fixed: match-depth playback grid
  collapsed the slider to 0 px at narrow widths; added a `max-width: 767px`
  three-row grid (controls, full-width slider, outcome toggle); clock bubble now
  edge-clamps inside the track instead of clipping at 0%/100%. `docs/er-diagram.md`
  remains absent/unchanged. Screenshots captured in `/tmp/opencode/t3-*.png`.
  Commit: TBD

## Key constants / config

- Shared component: `apps/web/src/shared/TimelineSlider.vue`; helper/types:
  `apps/web/src/shared/timeline.ts`.
- Unrelated existing files not touched unless required: stores' time semantics,
  data/processed, prep app, routes.
- Phase colors: `PRE/POST #71717a`, first half `#22c55e`, half-time `#eab308`
  (striped), second half `#ef4444`; score stretches `#64748b`, `#0d9488`,
  `#7c3aed`, `#b45309`; track light `#e4e4e7` / dark `#3f3f46`; fill = accent.
- Markers: goal dot = text-strong, yellow card `#eab308`, red card = ask.
- Clock format: `formatClock` seconds (`m:ss`, `KO−m:ss`, `45+...`, `HT m:ss`,
  `FT+m:ss`); phase short labels `KO`, `HT`, `2H`, `FT`.
- Sticky: top `0` in right console; z-index above charts; background panel +
  hairline border; mobile breakpoint `900px` shell stack, comparison sub-grid `767px`.
- Verification commands: `cd apps/web && bun run typecheck`, `bun run build`;
  dev server `bun run dev -- --port 4321 --host`; `agent-browser` screenshots.
