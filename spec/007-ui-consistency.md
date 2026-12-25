# 007 – UI consistency and calmer layout

- Status: complete, awaiting human review – 2026-12-24 (branch `spec/007-ui-consistency`, stacked on `spec/001-soccer-depth-visualizer-v2`)
- Owner: human
- Executor: orchestrator (`venice/claude-opus-5-6`) with one fresh subagent per task (`openrouter/meta/muse-ember-1.1`)
- Zero code in this spec – pseudo code only.
- ADR: `docs/adr/0007-ui-consistency.md`
- GitHub: epic #56, tasks in the TODO list

## Overall task

Make `/` (match depth) and `/compare` (comparison replay) behave and look like one
tool, with fewer dividing lines, **without removing any data**.

Principles:

1. Space separates, tint selects, lines are only for reading data.
2. One colour, one meaning.
3. One clock: match time.
4. The match timeline is the only bold element. Everything else is quiet.

## Adjacent tasks (out of scope)

- No analysis, commentary or insight copy. That goes in a separate blog.
- No change to prep pipeline, parquet, `meta.json`, metric formulas or thresholds.
- No removal of a venue, metric, chart, table column, ladder row, warning or export option.
- No new runtime dependency, no router library.
- `docs/er-diagram.md` does not exist and the data model is unchanged.
- Never edit `PLAN.md`. Never merge a PR.

## Rules for every task

- Read this whole spec, the ADR and `AGENTS.md` first. Do only your task.
- Work in `apps/web`. Match surrounding style: tokens in `shared/constants.ts`, mapped to
  CSS variables in `shared/theme.ts`, scoped styles in components. No new hardcoded hex
  outside `constants.ts`. Do not add comments where the code has none.
- Delete code, tokens and labels that your change leaves unused.
- Do **not** commit, push, switch branch, edit the spec or touch `.opencode/`. The
  orchestrator reviews and commits.
- Finish with `bun run typecheck` and `bun run build` passing, then check with
  `agent-browser` (own session name, dev server on a free port, stop both afterwards) on
  both routes, at 1440×900 and 390×844, light and dark: no console errors and no
  horizontal page scroll. Save screenshots in `/tmp/opencode/007/`.
- If blocked by something this spec does not cover, stop and report. Do not improvise.
- Report: files changed, what was verified and how, anything not done.

## Target layout

```
Match depth  Compare    Liverpool v Tottenham [v]    [Liverpool 53.5][Draw 23.5][Tottenham 22.5]
(>) 100x   36:12   ------------o--------------------   <- sticky: phases, events, score on the bar
------------------------------------------------------------------------------------------------
Venues            tools for this page only (zoom, window, export / log, range)
Events            [ book / depth ]
Match details     [ charts: shared time axis, shared crosshair ]
                  [ table ]
```

## TODO list

- [x] **T1 – Shared state in the URL, kick-off start, keyboard.** Function only, no restyle.
  - Both routes read and write the query params `game`, `outcome`, `t` (whole second).
    Invalid values fall back to defaults. Other params are preserved.
  - `game` and `outcome` update immediately. `t` updates when paused, on seek end and
    just before navigation, never on each playback frame. Use history replace, not push.
  - Default game stays per-route when no param exists. Default `t` on both routes is the
    second of `FIRST_HALF_START` in `meta.events`, falling back to 0. Remove the fixed
    `COMPARE_START_SEC`. Selecting another game resets outcome and time to defaults.
  - `Reset` on `/` returns to kick-off.
  - Links between routes carry `game`, `outcome` and `t`.
  - Space toggles playback on both routes using one shared helper with the current `/`
    rules (ignored in text fields, selects, buttons; ignored on key repeat).
  - Human verifier: open `/?game=liverpool-vs-tottenham&outcome=away&t=4000`, follow the
    link to `/compare`: same game, outcome and time. Reload keeps them. Space works on both.
  - Issue: #57 · Commit: 036df8f

- [x] **T2 – One shared sticky top bar.**
  - New shared component used by both routes. It is presentational: props in, events out;
    each page wires its own store.
  - Row 1: page switch (`Match depth`, `Compare`, current page marked with `aria-current`),
    game dropdown, outcome segmented control with the current mid per outcome where loaded.
  - Row 2: play, speed, match clock (period beneath), shared `TimelineSlider`.
  - `/compare` keeps current mids for all three outcomes. `/` shows the mid for the loaded
    outcome only (aggregate); do not load extra parquet files for it.
  - Score stretches show on the timeline of **both** routes.
  - Both rows stick to the top on desktop and on scroll. Target height 150px or less at 1440.
  - `/compare` page tools (event zoom, full match, window slider with its label, export)
    move into a normal, non-sticky tools section directly below.
  - Remove game and outcome pickers from both rails. Rail order: venues, events, match
    details. `/compare` gets the same match details block as `/`. The rail starts with the
    app title and tagline; remove the old route links and the `Comparison` label.
  - The drill-down chip on `/` stays available and must not shift the bar when it appears.
  - Video export must still render the page correctly, including the new bar; adjust the
    snapshot overrides if they target removed classes.
  - Human verifier: switching pages leaves the bar in the same place with the same game,
    outcome and time. Scroll to the bottom of either page: play and scrub still reachable.
  - Issue: #58 · Commit: 317fcff

- [x] **T3 – Fewer lines, quieter chrome.**
  - Remove: borders between rail sections; borders between rows in game, venue and event
    lists; list top borders; border around the main panel; border between rail and content;
    boxes/hairline grid around small charts; vertical chart gridlines; y-axis lines;
    y tick marks.
  - Keep: table header rule and light row rules; one divider between venue A and B; chart
    baseline (x axis); faint horizontal gridlines; outlines on form controls; warning rules.
  - The top bar shows a bottom rule only while the page is scrolled.
  - Replace removed lines with space from the existing scale: 24px between sections, 16px
    or more between charts. Hover and selected states use tint only, no coloured left bar.
  - One shared section heading, checkbox row and list row style, used by both routes.
    Remove the duplicated scoped versions.
  - Archivo for all words; JetBrains Mono only for numbers, prices, clocks and axis ticks.
  - Copy: no all-caps labels, no arrows in links, no middle dots in chart titles (write
    `Buy slippage, $100`). Remove the glow on chart dots.
  - Replace event emoji/icons with the timeline marker shapes (goal circle, yellow/red
    card) plus text, so nothing depends on an emoji font.
  - Human verifier: compare before/after screenshots; every number and chart is still there.
  - Issue: #59 · Commit: 711a24f

- [x] **T4 – One colour, one meaning.**
  - Teal and red mean bid and ask only. See the colour table below.
  - Accent (focus ring, play hover, selected, clock bubble, slider fill, checkbox) becomes
    neutral, based on the text colour.
  - A venue has the same colour on both routes: swatches, lines, column headings on
    `/compare`. Drop the separate A/B colours; keep the letters A and B.
  - Match phases are neutral greys, half-time hatched. Score stretches are neutral, with
    the lead shown by the label and a darker shade than a draw. Yellow and red card
    markers keep card colours. Remove the `/compare`-only phase overrides.
  - Trade sizes $10 / $100 / $1,000 on `/compare` run light to dark in that column's venue
    hue: venue mixed with panel, plain venue, venue mixed with text. The steps must be
    clearly different at a glance, with a matching line key beside each readout. Can't-fill
    rows use the same colours. (Revised in review: three close tints were unreadable.)
    Spread and liquidity lines use the venue colour. Ask / mid / bid keep red / text / teal.
  - Data-quality notes (low data, not ingested, stale, not fillable, warnings) are neutral
    muted text, not red.
  - Text on tints and all venue colours used as text meet 4.5:1; graphic lines meet 3:1.
  - Human verifier: no teal or red outside bids, asks, card markers and errors. Hyperliquid
    has the same colour on both routes, light and dark.
  - Issue: #60 · Commit: 46497d2

- [x] **T5 – One time axis and readable scales.**
  - `/` metric charts use match time ticks through the same helper as `/compare`. UTC of
    the current second is shown in match details, labelled `UTC now`.
  - Every time chart, including both heatmaps, shows goal lines and half-time shading.
  - Slippage and liquidity axes never go below 0. Aggregate spread can truly be negative:
    keep its negative range.
  - `/` metric charts cap the y domain with the same quantile approach as `/compare`.
    Values above the cap are drawn at the top edge with a small marker there. Real values
    stay in readouts and the table. Never drop or alter data.
  - On `/compare` slippage charts draw the largest size first and the smallest on top, so
    overlapping lines all stay visible. Readout order stays $10, $100, $1,000.
  - The large readout on each `/` metric chart is labelled `Aggregate`.
  - Fix the clipped last x label on the `/compare` depth charts.
  - Human verifier: slippage charts on `/` use most of their height; tick labels match
    between routes; spikes above the cap are visibly marked.
  - Issue: #61 · Commit: 291ea8d

- [x] **T6 – Linked crosshair and click to seek.**
  - Hovering any time chart or heatmap shows a vertical crosshair at the same second in
    all time charts on that page, and a small readout with match time and each series value
    in the hovered chart (`/`: every visible venue; `/compare`: every series).
  - Clicking or tapping seeks there and pauses. Hover never changes playback.
  - Hover state is one shared second-or-none value. Update at most once per animation
    frame and do not rebuild chart paths on hover.
  - Readout stays inside the chart, does not capture the pointer and is not in exports.
  - Existing keyboard control of the timeline remains the accessible equivalent.
  - Human verifier: hover one chart and see the line in all others; click and the playhead,
    book and table move to that second.
  - Issue: #62 · Commit: 0a0c14a

- [x] **T7 – Same data, less scrolling.**
  - `/compare`: metric charts sit in two venue columns under one heading row with the venue
    name, which sticks below the top bar. Chart titles drop the venue name. Only the last
    chart of a column shows time labels; the others keep the baseline. Chart height 140px.
  - `/`: the same shared-axis rule for each of the two columns. Mid price stays full width
    with its own labels.
  - Section jump links in the top bar row 1 area or directly beneath it. `/`: Depth,
    Metrics, Table. `/compare`: Books, Heatmaps, Metrics. Real anchors, offset for the
    sticky bar, current section marked.
  - Table wording: venue without a quote at that second shows a muted `—`; `can't fill` is
    used only for the $10 / $100 / $1,000 columns when a book exists. Table time in the
    heading is match time, not a raw second.
  - Table numbers and their headers are right-aligned. Display values that round to zero
    show as `0¢`, never `-0.000¢` or `0.000¢` (display only, table and all readouts).
  - On `/compare` book, heatmap and metric titles share one left edge per column (the right
    column is about 4px off today).
  - The rail is one scroll area ordered venues, match details, events. Match
    details are reachable without scrolling through every event, at any window height.
  - Human verifier: at 1440px `/compare` is at least 20% shorter than the 2605px baseline,
    with the same five metrics, two books and two heatmaps.
  - Issue: #63 · Commit: 05ce630

- [x] **T8 – Mobile.**
  - At 900px and below the rail is a drawer opened by a `Venues and events` button. Closed
    by default. Native `dialog` behaviour: focus moves in, Escape closes, focus returns.
    There is one instance of the rail content, not a duplicate.
  - The sticky part on mobile is play, clock and timeline only, 130px or less. Page switch,
    game and outcome scroll away above it.
  - Touch targets are 40px or more for play, drawer, outcome and dropdown controls.
  - Below 767px metric charts on both routes are one full-width column. `/compare` orders
    them A then B per metric, each labelled with its venue. (Clarified in review: two
    columns left about 75px per plot.) Time labels never overlap and no readout is cut off.
  - Human verifier: at 390×844 the first chart starts within the first screen on both
    routes; the drawer works by touch and keyboard.
  - Issue: #64 · Commit: cd7494a

- [x] **T9 – Verification and docs.**
  - Check every human verifier above on both games, light and dark, 1440, 900 and 390.
    Fix defects found. Known from review, all at 390px: outcome labels are not vertically
    centred in their buttons; Depth range and Depth unit should share one row; when time
    labels collide keep `0:00` and `HT` before `KO-30:00`.
  - Record a short real export and confirm the output file is a valid, non-empty MP4 with
    the right layout, or state exactly why the environment cannot encode it.
  - Export file name uses the selected game instead of the fixed Liverpool name.
  - Update README (routes, query params, shortcuts, spec and ADR links) and the ADR
    verification section with measured results.
  - Human verifier: README is accurate; ADR lists evidence.
  - Issue: #65 · Commit: a92946b

## Key constants

| Token | Light | Dark | Used for |
|---|---|---|---|
| page | `#fafafa` | `#18181b` | background, rail |
| panel | `#ffffff` | `#27272a` | main panel |
| text / accent | `#18181b` | `#e4e4e7` | text, focus, selection base |
| muted | `#52525b` | `#a1a1aa` | secondary text |
| bid | `#0d9488` | `#2dd4bf` | bids only (fills and lines) |
| ask | `#e11d48` | `#fb7185` | asks only |
| polymarket | `#2563eb` | `#60a5fa` | venue |
| hyperliquid | `#b45309` | `#fbbf24` | venue |
| pascal | `#7c3aed` | `#a78bfa` | venue |
| magicmarkets | `#a21caf` | `#f0abfc` | venue |
| predictfun | `#4d7c0f` | `#a3e635` | venue |
| sxbet | `#475569` | `#94a3b8` | venue |
| limitless | `#78350f` | `#d6a77a` | venue |
| pred | `#71717a` | `#a1a1aa` | venue |
| phase: pre, post | `#d4d4d8` | `#3f3f46` | timeline |
| phase: halves | `#a1a1aa` | `#71717a` | timeline |
| score: draw / lead | `#71717a` / `#3f3f46` | `#52525b` / `#a1a1aa` | timeline; label must contrast |

- If a bid or ask colour is used for small text and misses 4.5:1, add a text-only shade of
  the same hue instead of changing the fill.
- Query params: `game`, `outcome`, `t`. Outcomes: `home`, `draw`, `away`.
- Breakpoints stay at 900px (shell) and 767px (sub-grids).
- Baselines at 1440×900 before this spec: `/` 2103px, `/compare` 2605px. At 390×844 the
  first panel started at 1249px on `/` and 915px on `/compare`.

## Risks

- Video export clones the page. Sticky, dialog and hover elements can break it: test it.
- `/` and `/compare` use separate stores. This spec shares components and URL state, not
  stores.
- Neutral phase and score colours replace choices from ADR 0003 and ADR 0006.
