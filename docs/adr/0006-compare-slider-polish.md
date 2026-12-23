# ADR 0006 – Compare timeline slider polish

- Status: accepted – implemented 2026-12-23 (T1–T4)
- Date: 2026-12-23
- Branch: `spec/006-compare-slider-polish` (stacked on `spec/005-unified-timeline-slider`)
- Related spec: `spec/006-compare-slider-polish.md`
- GitHub: epic #50, tasks #51–#54

## Context

After spec 005 unified the timeline sliders, human review of `/compare` found four
visual annoyances:

- The descriptive phase band labels (`Pre-match`, `1st half`, `Half time`,
  `2nd half`, `Post`) add a redundant row under the comparison scrubber next to the
  `KO / HT / 2H / FT` phase markers.
- The comparison window slider still used the teal `--color-accent` for its
  selection overlay and focus ring, clashing with the neutral/phase-colored bar.
- Score stretch colors cycled by segment index, so equal scores changed color
  (`0–0` slate vs `1–1` violet) and home leads changed color (`1–0` teal vs `2–1`
  amber). Colors should communicate score state instead.

## Decisions

### 1. Hide descriptive band labels on comparison only

- Remove the `band-labels` prop binding from `ScrubberTimeline.vue`; comparison no
  longer renders the descriptive label lane.
- Keep the optional `bandLabels` prop/lane in shared `TimelineSlider.vue` so the
  component contract remains reusable; only the comparison usage is removed.
- `KO / HT / 2H / FT` phase markers stay as the compact phase labels.

### 2. Neutral window slider selection

- Remove all `--color-accent` (teal) usage from `WindowSlider.vue`.
- Style selection fill and inset border with neutral `--color-text` color-mix
  tokens (10% fill, 45% edge) and use `--color-text` for the `:focus-visible`
  outline. This keeps the selected window visible in both light and dark themes
  without introducing a new palette color.
- Preserve phase-band backdrop, handles, seconds window label, pointer drag,
  keyboard ±60 s and min-span guard.

### 3. Score stretches color by score state

- Replace index-cycling score colors with semantic state tokens:
  - draw (`home === away`): grey `#64748b` (same as `0–0`)
  - home lead (`home > away`): teal `#0d9488` (same as `1–0`)
  - away lead (`home < away`): violet `#7c3aed`
- Expose them as CSS variables `--timeline-score-draw`,
  `--timeline-score-home`, `--timeline-score-away` through `theme.ts` and map them
  in `COMPARE_TIMELINE_COLORS`.
- Drop the unused fourth score color slot; keys/labels/boundaries remain unchanged.

### 4. Scope and branching

- Web UI/constants/theme only; no store time semantics, data, export or route
  changes. Match depth (`/`) is unaffected.
- Branch `spec/006-compare-slider-polish` is stacked on spec 005; PR targets `main`
  and must not be merged by the agent.

## Flows

```
ScrubberTimeline.vue
  -> TimelineSlider (phaseBands, markers, phaseMarkers, scoreStretches; no bandLabels)
  -> getScoreStretches(meta):
       running home/away -> draw | home lead | away lead
       -> COMPARE_TIMELINE_COLORS.score.draw|home|away
       -> --timeline-score-draw|home|away

WindowSlider.vue
  -> phase-band backdrop + neutral selection overlay (--color-text mix)
  -> handles / drag / keyboard setWindow unchanged
```

## Verification

- [x] `cd apps/web && bun run typecheck && bun run build` pass.
  Verified 2026-12-23: `vue-tsc --noEmit` clean; Vite production build succeeded
  (178 modules transformed).
- [x] `agent-browser` smoke on `/compare` (Liverpool vs Tottenham and Man City vs
  Hull deep link), light/dark, desktop 1440×900 and narrow 390×844: no descriptive
  phase labels under scrubber, neutral window slider (no teal), score stretches
  state-colored, no console errors, no horizontal overflow.
  Verified 2026-12-23: all 8 game/theme/viewport combinations show zero
  `.band-label-lane`/`.band-label` nodes and only KO/HT/2H/FT phase markers;
  `.range-selection` computed fill is `color-mix(--color-text 10%)` with 45%
  inset border and focus-visible outline is `--color-text` (no teal); score
  stretches render `rgb(100, 116, 139)` for draws (`0–0`, `1–1`) and
  `rgb(13, 148, 136)` for home leads (`1–0`, `2–1`, `2–0`); keyboard ±60 s and
  pointer drag work; zero page errors and no horizontal overflow
  (`scrollWidth === innerWidth` at 1440 and 390). Screenshots:
  `/tmp/opencode/t4-{liverpool,man-city}-{light,dark}-{desktop,narrow}.png`.
- [x] Confirm `docs/er-diagram.md` absent/unchanged.
  Verified 2026-12-23: file absent and no changes to any ER diagram doc.

## Consequences / open risks

- Shared `TimelineSlider` retains band-label support even though compare no longer
  uses it; any future route can opt in without component changes.
- Score stretch colors are no longer unique per segment, so adjacent stretches with
  the same state share a color; labels and hairline borders still separate them.
