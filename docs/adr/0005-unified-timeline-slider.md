# ADR 0005 – Unified persistent timeline slider

- Status: accepted – implemented and verified 2026-12-23 (T1–T3; T3 pending commit)
- Date: 2026-12-23
- Branch: `spec/005-unified-timeline-slider` (stacked on `spec/004-comparison-game-selector`)
- Related spec: `spec/005-unified-timeline-slider.md`
- GitHub: epic #45, tasks #46–#48

## Context

Match depth (`/`) and comparison (`/compare`) both have playback timeline sliders, but
they look and behave differently:

- `/` playback bar: native range input over thick phase-colored bands, goal/card
  markers above, `KO / HT / 2H / FT` phase labels below, minute/text clock
  (`Pre-match`, `45'`).
- `/compare` timeline: a two-handle WindowSlider (thin teal track + handles,
  seconds window label `KO−30:00 → FT+2:28`) plus a bespoke ScrubberTimeline
  (bubble `0:00`, thin track/fill, event markers, thin phase bands with labels,
  colored score stretches).

The human asked for the sliders on both pages to share one style, liking (1) the
bar from match depth and (2) the seconds from comparison, extracted into a separate
component and persisted at the top of each page.

## Decisions

### 1. One shared playhead slider component

- Add `apps/web/src/shared/TimelineSlider.vue` as the single playback timeline
  slider used by both routes, plus `apps/web/src/shared/timeline.ts` for shared
  types/clipping/position helpers.
- The component is store-agnostic: pages pass phases, markers, optional score
  stretches and clock text; it emits input/scrub-start/marker-click/phase-seek.
- Render layers combine both liked designs:
  1. comparison-style seconds clock bubble pinned above the playhead;
  2. match-depth marker lane (goal dots, yellow/red card bars, other event icons);
  3. match-depth thick phase-colored band bar (half-time striped) with native range
     input and custom thumb;
  4. clickable phase marker lane (`KO`, `HT`, `2H`, `FT`);
  5. optional clipped phase label lane (comparison descriptive labels);
  6. optional score stretch lane (comparison score segments `0–0`, `1–0`, ...).
- All bands/stretches/markers are clipped and positioned as percentages of the
  active `[min, max]` range, so match-depth drill windows and comparison event
  windows reuse the same code.
- Keyboard: native range arrows (±1 s) plus component Shift+ArrowLeft/Right (±60 s);
  match-depth Space playback toggle stays page-level and range input remains
  allowed for Space.

### 2. Seconds from comparison everywhere

- Reuse `formatClock` (`shared/compare.ts`) as the single seconds formatter
  (`m:ss`, `KO−m:ss`, `45+...`, `HT m:ss`, `FT+m:ss`).
- Both pages show seconds in the shared slider bubble and in their main clock.
  Match depth replaces its text/minute primary clock with the seconds string and
  keeps the period label (`Pre`, `1H`, `HT`, `2H`, `FT`) as secondary text.
- Comparison keeps its existing topbar seconds clock and `WindowSlider` seconds
  window label.

### 3. Persist at the top of each page

- The slider dock is sticky at the top of the right console on both routes:
  match depth's playback section and comparison's timeline section
  (`position: sticky; top: 0`, panel background, hairline border, z-index above
  scrolling content).
- Right-pane clipping must not trap sticky (`overflow: hidden` creates a scroll
  container); switch to a non-trapping clip approach (`overflow: clip` or remove
  hidden overflow) and verify with browser scrolling on desktop and mobile.

### 4. Comparison WindowSlider stays a range control, restyled to match

- Window selection remains separate from playhead state (min 30 s span, drag apply
  on release, keyboard ±60 s, `currentSec` clamping).
- Restyle its track/handles to the shared visual language: phase-band backdrop
  across the full match, thick pill track radius, match-depth-style round thumb
  handles, retained seconds window label (`start → end`).

### 5. Scope and branching

- Only web UI/component/constant changes are needed; no prep/data/store semantics
  changes, route changes or export format changes.
- Branch `spec/005-unified-timeline-slider` is stacked on spec 004 because `main`
  does not contain `apps/web` yet. PR targets `main` and must not be merged by the
  agent.

## Flows

```
match depth:
  store meta/playback/filters -> Playback.vue computes:
    phase bands (playback phases clipped to drill range),
    goal/card markers (clickable drill), KO/HT/2H/FT phase markers,
    clockText = formatClock(currentSec)
  -> TimelineSlider.vue (shared)
  -> input -> playback.scrub(sec) ; scrub-start -> playback.pause()
  -> marker-click -> filters.toggleDrill(event)
  -> phase-seek -> playback.pause() + playback.seek(sec)
  -> sticky playback dock at top of right console

comparison:
  store meta/window/frames -> ScrubberTimeline.vue computes:
    phase bands + score stretches (clipped to window),
    event markers from getCompareEvents, KO/HT/2H/FT phase markers,
    clockText = store.clockText (formatClock)
  -> TimelineSlider.vue (shared)
  -> input -> store.seek(sec) (window range unchanged)
  -> phase-seek -> store.seek(sec)
  -> sticky timeline dock at top of right console

WindowSlider:
  full-match phases backdrop + selection highlight + match-depth-style handles
  -> setWindow(start, end) with min-span guard and seconds label
```

## Verification

- [x] `cd apps/web && bun run typecheck && bun run build` pass.
- [x] `agent-browser` smoke on `/` and `/compare` in light/dark, desktop (1440×900)
  and narrow (390×844): shared bar/seconds visuals, sticky top on scroll,
  match-depth playback/speed/Space/drill markers/phase seek/outcome toggle,
  comparison window range/scrubber keyboard/play/zoom/full/score stretches/event
  zoom/both games (default Liverpool vs Tottenham and Man City vs Hull deep
  link), no console errors and no horizontal overflow.
- [x] Confirm `docs/er-diagram.md` absent/unchanged.
- T3 defect fixed: playback controls now switch to a three-row grid at
  `max-width: 767px` so the shared slider keeps full width on narrow screens.

## Consequences / open risks

- Stacked PR contains spec 001–004 commits while base `main` lacks `apps/web`.
- Sticky inside the rounded console needs an overflow strategy that does not trap
  sticky; verify clipping of child panels and border radius.
- Shared slider must stay purely presentational; future timeline features should
  extend its props rather than fork per-page slider markup.
- Removing bespoke comparison scrubber markup changes DOM hooks; keep aria labels
  and stable classes/roles where existing smoke flows rely on them.
