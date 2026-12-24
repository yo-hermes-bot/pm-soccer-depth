# ADR 0007 – UI consistency and calmer layout

- Status: accepted – implementation in progress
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

Filled in by T9.
