# ADR 0007 – UI consistency and calmer layout

- Status: accepted – implemented in spec 007 (T1–T9)
- Date: 2026-12-24
- Branch: `spec/007-ui-consistency` (stacked on `spec/001-soccer-depth-visualizer-v2`)
- Related spec: `spec/007-ui-consistency.md`
- Supersedes in part: ADR 0003 (phase and venue colours), ADR 0006 (score stretch colours,
  `/compare` phase colours)

## Context

`/` and `/compare` share a theme but not behaviour. The outcome picker, clock, start time,
sticky controls and keyboard shortcut all differ. Teal and red mean bid and ask, but also
venues, match phases, scores and trade sizes. The same grey line separates sections, rows
and charts, so no boundary stands out.

## Decisions

1. **Shared top bar, separate stores.** One presentational bar takes props and emits
   events. Merging the two playback stores was rejected: they model different windows
   (drill-down and free range) and the merge would risk behaviour for no visible gain.
2. **The URL carries state between pages.** `game`, `outcome` and `t`. This gives shareable
   links and survives the full page load between routes without adding a router.
3. **Match time everywhere, starting at kick-off.** UTC stays in match details.
4. **One colour, one meaning.** Bid and ask own teal and red. Accent, phases and scores are
   neutral. Each venue has one colour on both routes.
5. **Space separates, tint selects, lines are for reading data.** Table rules, the A/B
   divider, chart baselines and horizontal gridlines stay. Other rules go.
6. **Cap scales, mark what is capped.** Extreme values no longer flatten the chart. They
   are marked at the edge, and real values stay in readouts and the table.
7. **Shorter page through shared axes**, not by hiding metrics.
8. **Mobile puts charts first** and moves the rail to a drawer.

## Flows

```
load page -> read game/outcome/t from URL -> validate -> store
seek end | pause | outcome or game change -> replace URL
page switch -> write t -> navigate with the same three params

page store -> props -> TopBar -> events -> page store

pointer over any time chart -> shared hover second -> crosshair in every time chart
click -> pause + seek -> playhead, books, table
```

## Consequences

- PR targets `spec/001-soccer-depth-visualizer-v2`, like specs 002 to 006, because `main`
  does not contain the web app. The agent does not merge it.
- Phase colours are quieter. Labels (KO, HT, 2H, FT) and hatching carry the meaning.
- Two playback implementations remain.

## Verification

Measured by T9 (agent-browser, own session `t9-007`, dev server on port 5219;
screenshots and result logs in `/tmp/opencode/007/t9-*.png`, `t9-results.txt`,
`t9-special.txt`, `t9-export.txt`). `bun run typecheck` and `bun run build` pass.

- Matrix: both routes × both games (`liverpool-vs-tottenham`, `man-city-vs-hull`) ×
  light/dark × 1440×900, 900×900, 390×844 (24 combinations): no console or page errors,
  no horizontal page scroll (`scrollWidth − innerWidth = 0`) anywhere.
- Page height at 1440: `/compare` 2076px (baseline 2605px, 20.3% shorter, meeting the T7
  verifier), `/` 2037px (baseline 2103px). Top bar 148px at 1440 (target ≤150px); the
  sticky mobile playback row is 124px at ≤900px (target ≤130px) and the play button stays
  visible with the bar at `top: 0` when scrolled to the bottom.
- Mobile first chart (document top at 390×844): depth chart 370px (Liverpool) / 332px
  (Man City) and the first `/compare` book chart 702px / 664px, all within the first
  844px screen. Touch targets at ≤900px: play 44px, outcome buttons and game dropdown 40px.
- Known 390px review defects, fixed and re-measured: outcome labels are vertically centred
  (label centre offset 0px in all six combinations); Depth range and Depth unit share one
  row (equal tops, 163px wide each); axis tick labels do not overlap in either game and
  `0:00`/`HT` win collisions (Liverpool keeps `0:00`, `HT`, `90:00`; Man City keeps
  `0:00`, `30:00`, `HT`, `90:00`, with `KO−30:00` dropped where it collides).
- URL state (T1 verifier): `/?game=liverpool-vs-tottenham&outcome=away&t=4000` loads away
  pressed at match clock 36:40; the Compare link carries the same three params, reload
  keeps them, and Space toggles play/pause on both routes.
- Hover (T6 verifier): hovering a depth metric chart shows the crosshair in all nine
  metric charts without changing the clock; the drawer (T8) is a native `dialog`, closed
  by default, focus moves in on open and returns to the `Venues and events` button on Escape.
- Export (real, not mocked): a 15s `/compare` export for Man City vs Hull at 1440×900 light
  reached `Ready. Press Save.` then `Saved.` The file is a valid MP4: 8,409,165 bytes,
  ISO Media `ftyp isom`, and Chrome decodes it with no error at duration 15.0s and
  1440×2076 (the full page height). A frame at 7s shows the correct layout: shared top bar,
  rail, both order books and ladders, both heatmaps and the metric charts, with the clock
  advancing. The download name is `<selected-game-slug>.mp4`
  (fallback `compare-replay.mp4`); the fixed Liverpool name was removed.
- Export defects found in orchestrator review and fixed. Both predate spec 007. Heatmap images
  lost their Vue scoped-style attribute and overflowed into the next column; the font filter
  looked for `U+0000-00FF` while Chrome serializes `U+0-FF`, so exports used a fallback
  font. The export was recorded again after the fix, and its frame at 7s matches the page.
