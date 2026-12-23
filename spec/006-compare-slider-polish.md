# 006 – Compare timeline slider polish

- Status: complete – 2026-12-23 (branch `spec/006-compare-slider-polish`, stacked on `spec/005-unified-timeline-slider`)
- Owner: human
- Executor: orchestrator with per-task subagents (`deepseek/deepseek-v4.1-flash-1214`)
- Zero code in this spec – pseudo code only.
- GitHub: epic #50, tasks #51–#54
- ADR: `docs/adr/0006-compare-slider-polish.md`

## Overall task

Apply four human-requested visual tweaks to the comparison page (`/compare`) timeline dock:

1. Remove the descriptive phase labels (`Pre-match`, `1st half`, `Half time`,
   `2nd half`, `Post`) shown under the comparison scrubber slider.
2. Remove teal from the comparison window slider (the `WindowSlider` selection
   overlay and focus outline).
3. Color score stretch bars by score state so `1–1` shares the same grey as `0–0`
   (all draws grey).
4. Color score stretch bars by score state so `2–1` shares the same teal as `1–0`
   (all home-leading scores teal).

Keep all existing comparison behavior, match-depth behavior, accessibility hooks,
and shared `TimelineSlider` contract intact.

## Adjacent tasks (out of scope)

- No prep pipeline, parquet, meta, processed-data, store time semantics or route changes.
- No change to play/seek/window drag/keyboard behavior or min-span guard.
- No change to match depth (`/`) slider visuals or behavior.
- No new chart/feature, no export format change.
- No ER diagram change (`docs/er-diagram.md` absent/unchanged).
- No merge of any PR to `main`; PR stays open for human review.

## Design

### 1. Comparison scrubber hides descriptive band labels

- `ScrubberTimeline.vue` stops enabling the optional `bandLabels` lane on the shared
  `TimelineSlider` (remove the `band-labels` prop binding).
- The shared `TimelineSlider.vue` keeps its optional `bandLabels` prop/lane for any
  future consumer; no shared component deletion required.
- KO/HT/2H/FT phase markers, event markers, score stretches, phase bands and the
  clock bubble remain unchanged.

### 2. WindowSlider uses neutral styling instead of teal

- `WindowSlider.vue` currently styles `.range-selection` with `--color-accent`
  (teal accent tint + teal border) and `.range-handle:focus-visible` with
  `--color-accent` outline.
- Replace both with neutral theme-driven colors based on `--color-text`:
  - selection fill: `color-mix(in srgb, var(--color-text) 10%, transparent)`
  - selection edge: `color-mix(in srgb, var(--color-text) 45%, transparent)` inset
    border
  - focus-visible outline: `var(--color-text)`
- Keep the phase-band backdrop, pill track, handle size/colors, seconds label,
  pointer drag and keyboard ±60 s behavior unchanged.
- No teal `--color-accent` remains in `WindowSlider.vue`.

### 3. Score stretches color by score state

- Today `getScoreStretches` assigns colors by stretch index cycling through four
  palette slots, so `0–0` is slate, `1–0` teal, `1–1` violet, `2–1` amber.
- Change color selection to depend on the running score relationship:
  - draw (`home === away`, including `0–0`, `1–1`, ...) -> slate grey (`#64748b`)
  - home lead (`home > away`, including `1–0`, `2–1`, ...) -> teal (`#0d9488`)
  - away lead (`home < away`, including `0–1`, `1–2`, ...) -> violet (`#7c3aed`)
- Replace index-cycle tokens with semantic CSS variables in `theme.ts` +
  `constants.ts`:
  - `--timeline-score-draw` -> `#64748b`
  - `--timeline-score-home` -> `#0d9488`
  - `--timeline-score-away` -> `#7c3aed`
- `COMPARE_TIMELINE_COLORS` exposes the three semantic tokens; `getScoreStretches`
  picks the token from the home/away comparison. Remove unused fourth score color.
- Score labels, segment boundaries, clipping and `key` uniqueness stay the same.

## Architecture

```
ScrubberTimeline.vue
  -> TimelineSlider (no bandLabels prop)
  -> getPhaseBands / getScoreStretches
       -> score state (draw / home lead / away lead)
       -> COMPARE_TIMELINE_COLORS semantic token
       -> theme CSS vars --timeline-score-draw/home/away

WindowSlider.vue
  -> neutral --color-text color-mix selection + focus outline
  -> phase-band backdrop + range handles unchanged
```

## TODO list

Rules: every task ends in a human-verifiable state; function before theme; each task
is committed separately and its hash recorded. Subagents get fresh context per task
and do not commit; orchestrator reviews, verifies and commits. Do not stop past a
task without human permission unless executing the active spec directive.

- [x] **T1 – Remove descriptive phase labels under comparison slider.** (#51)
  Remove the `band-labels` binding in `ScrubberTimeline.vue` so the comparison
  scrubber no longer renders the Pre-match / 1st half / Half time / 2nd half / Post
  label lane; leave shared optional prop and all other lanes/behavior intact;
  typecheck.
  Human verifier: `/compare` scrubber has no descriptive phase label row under the
  slider, while KO/HT/2H/FT markers, event markers, score stretches and clock bubble
  still show; `/` unchanged; `bun run typecheck` passes.
  Commit: f860954
- [x] **T2 – Remove teal from comparison window slider.** (#52)
  Replace `--color-accent` teal styling on `WindowSlider.vue` selection fill, inset
  border and focus-visible outline with neutral `--color-text` color-mix tokens;
  keep all window behavior unchanged; typecheck.
  Human verifier: `/compare` window slider has no teal tint, teal border or teal
  focus outline in light/dark; selected window remains visibly highlighted in
  neutral grey; drag/keyboard/min-span and phase-band backdrop work;
  `bun run typecheck` passes.
  Commit: ff973a4
- [x] **T3 – Color score stretches by score state.** (#53)
  Add semantic score-state tokens (draw grey `#64748b`, home lead teal `#0d9488`,
  away lead violet `#7c3aed`) in constants/theme and select stretch color from
  home/away comparison in `getScoreStretches`; remove index-cycle and unused fourth
  score token; typecheck.
  Human verifier: `/compare` score lane shows `0–0` and `1–1` same grey, `1–0` and
  `2–1` same teal, away-leading scores distinct violet; labels/boundaries unchanged;
  `bun run typecheck` passes.
  Commit: ede09a8
- [x] **T4 – Verification, docs and browser smoke.** (#54)
  Run typecheck and production build; `agent-browser` smoke on `/compare` for both
  games, light/dark, desktop/narrow confirming the four polish changes and no
  console errors or overflow; update README/spec/ADR status and verification notes;
  confirm ER diagram unchanged/absent.
  Human verifier: `cd apps/web && bun run typecheck && bun run build` pass; browser
  evidence shows no descriptive labels under compare scrubber, neutral window
  slider, state-colored score stretches; docs updated.
  Verification notes (2026-12-23): `cd apps/web && bun run typecheck && bun run build`
  pass (Vite 8.4.5, 178 modules transformed). `agent-browser` smoke on
  `http://localhost:4321/compare` (Liverpool vs Tottenham) and
  `/compare?game=man-city-vs-hull` across light/dark and 1440×900 / 390×844:
  `.band-label-lane` and `.band-label` count 0, `.scrubber` text contains no
  descriptive phase labels and KO/HT/2H/FT are visible; `.range-selection` uses
  neutral `--color-text` color-mix fill/inset border and handle `:focus-visible`
  outline is `--color-text` (`rgb(24, 24, 27)` light / `rgb(228, 228, 231)` dark);
  score stretches computed `rgb(100, 116, 139)` for `0–0`/`1–1` and
  `rgb(13, 148, 136)` for `1–0`/`2–1` (Liverpool) and `1–0`/`2–0`/`2–1`
  (Man City); window keyboard ±60 s and pointer drag verified; zero page errors,
  no console errors beyond Vite debug lines, and no horizontal overflow
  (`scrollWidth === innerWidth`). Screenshots saved at
  `/tmp/opencode/t4-{liverpool,man-city}-{light,dark}-{desktop,narrow}.png`.
  `docs/er-diagram.md` absent and unchanged.
  Commit: 1b9e346

## Key constants / config

- Branch: `spec/006-compare-slider-polish`, stacked on `spec/005-unified-timeline-slider`;
  PR targets `main` and must not be merged by agent.
- Files: `apps/web/src/features/compare-timeline/ScrubberTimeline.vue`,
  `apps/web/src/features/compare-timeline/WindowSlider.vue`,
  `apps/web/src/shared/compare.ts`, `apps/web/src/shared/constants.ts`,
  `apps/web/src/shared/theme.ts`.
- Score state colors: draw `#64748b`, home lead `#0d9488`, away lead `#7c3aed`;
  CSS vars `--timeline-score-draw`, `--timeline-score-home`, `--timeline-score-away`.
- Window selection neutral styling: `--color-text` mixes 10% fill / 45% edge;
  focus outline `--color-text`.
- Verification commands: `cd apps/web && bun run typecheck && bun run build`;
  dev server `bun run dev -- --port 4321 --host`; `agent-browser` screenshots.
