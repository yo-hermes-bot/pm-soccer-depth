# 002 – Comparison Replay Page

- Status: complete – 2026-12-23 (branch `spec/002-comparison-page`, stacked on `spec/001-soccer-depth-visualizer-v2`)
- Owner: human
- Executor: agent, task by task, with `@exec_spec_push`
- Zero code in this spec – pseudo code only.
- Reference: `claude.html` (Liverpool 2–1 Spurs orderbook replay)
- GitHub: epic #23, tasks #24–#32
- ADR: `docs/adr/0002-comparison-page.md`

## Overall task

Add a new `/compare` page to `apps/web` reproducing the `claude.html` comparison replay on
top of existing processed parquet data:

- Venue A vs Venue B replay for one match outcome (`home | draw | away`).
- Top bar: venue A/B selects, outcome buttons with live mids, play/pause, speed, event
  zoom, Full match, clock, two-handle window slider, timeline scrubber with phase bands,
  event icons, score stretches and current-time knob.
- Sidebar: event list with "Yellows & subs" toggle; clicking an event zooms the window to
  it, seeks, stops playback and sets a `t - 60 s` reference.
- Main: per-venue cumulative order-book depth curves + top-9 ladder + bid/ask % bar;
  optional liquidity heatmap; paired line charts for ask/mid/bid, spread, liquidity and
  buy/sell slippage (can't-fill markers, 1-min-before liquidity line); MP4 export.
- Existing `/` visualizer stays intact and links to `/compare`; comparison page links back.

## Adjacent tasks (out of scope)

- No prep pipeline or processed-data changes: parquet/meta already contain every series.
- No new matches or ingestion; no ER diagram change (verify `docs/er-diagram.md` absent/unchanged).
- No aggregate `all` venue in the A/B selects (claude.html lists only real venues; ignore `all`).
- No server-side export; video encoding is browser-only WebCodecs.

## Data mapping (parquet/meta -> claude.html)

- Reference data matches `data/processed/liverpool-vs-tottenham`: same seconds/events/venues
  minus low-data `limitless`/`pred` and aggregate; `LINEUP_CONFIRMED` is outside the window.
- Default game is `liverpool-vs-tottenham` (fallback first game in `index.json`).
- Venue list = `meta.venues` excluding `all`; default A = `polymarket`, B = `hyperliquid`.
- Outcome labels = `meta.home_team`, `Draw`, `meta.away_team`; title = home score–away score
  with full team names (e.g. `Liverpool 2–1 Tottenham Hotspur`). Event team abbreviation =
  first 3 uppercase letters of team name (`LIV`/`TOT`).
- Book lookup: `rows` sorted by venue index; index per `(outcome, venue)` by `t`.
- Depth levels: parquet `bid_px_micros`/`bid_sz_micros` descending, ask ascending, micros
  / 1e6 -> price in cents (0–100), shares = size. No 30-level truncation or extension; use
  full stored depth. Cumulative shares computed per side.
- Mid = `mid_c`. Spread shown on comparison page = `best_ask_c - best_bid_c` (touch spread,
  matching claude.html), not `spread_10_c`.
- Liquidity = `liq_5c_usd`.
- Slippage shown "from mid" = half-spread/touch distance + parquet relative walk:
  - buy: `(best_ask_c - mid_c) + buy_slip_<size>_c`
  - sell: `(mid_c - best_bid_c) + sell_slip_<size>_c`
  - null + side has levels => "can't fill" ✕; null with no levels => n/a.
- Heatmap computed client-side from full levels: per 1c price bin accumulate notional
  `price * shares` (both sides) across all books at that second; intensity alpha =
  `min(1, (normalized_log_density)^2 * 2.2)` (or equivalent log scale); bids green below
  mid, asks red at/above mid; mid line white/foreground.
- Events from `meta.events`; show events inside `[0, n-1]`, exclude `*_OFF` substitution
  entries, hide yellows/subs unless toggle on (`type === YELLOW_CARD` or type includes `SUB`
  minor); icons: goal, yellow, red/second-yellow, sub `⇄`, disallowed/cancelled `🚫`, phases
  bullet; running score computed over all goals in order. 1-min-before reference = clicked
  event `t_sec - 60` clipped to window start (null on Full match / range change).

## Architecture

- Simple path routing in app entry/shell: pathname starts with `/compare` -> ComparisonPage,
  else existing visualizer. Links between views; no router dependency.
- New feature slices under `apps/web/src`:
  - `stores/compare.ts` – selected game/outcome, all outcomes cache, venue A/B, time/window/
    playback, ref/sel event, zoom, minor toggle, chart display options, export state.
  - `features/compare-topbar/` – title/export row + sticky top bar controls.
  - `features/compare-events/` – sidebar event list + minor checkbox.
  - `features/compare-timeline/` – window two-handle range + scrubber timeline.
  - `features/compare-books/` – controls, depth curve pair, ladder, bid/ask bar.
  - `features/compare-heatmap/` – heatmap canvas pair.
  - `features/compare-charts/` – metric pair charts (price/spread/liquidity/slippage).
  - `features/compare-export/` – export bar + WebCodecs/Mp4Muxer pipeline.
  - `pages/ComparisonPage.vue` – composes slices.
- Shared helpers in `shared/compare.ts` (clock, axis ticks, event filtering/icons, metric
  accessors) and constants in `shared/constants.ts` (colors, defaults, sizes).
- Data loading reuses `outcomeLoader` (hyparquet) and `loadGameMeta`/`loadProcessedIndex`.
  On init load default game meta and load all 3 outcomes in background/cache so outcome
  button mids are available; switching outcome switches displayed frame without reload.

## TODO list

Rules: every task ends in a human-verifiable state; function before theme; each new
integration is its own step. Commit hashes recorded after commits.

- [x] **T1 – Route, comparison store, shell and data wiring.**
  Add `/compare` route + ComparisonPage shell, link from existing app, comparison store
  loading default game meta and all outcomes; plain readouts for title, venues, outcome
  mids, clock, loading/error. Human verifier: `cd apps/web && bun run typecheck` and `/`
  link opens `/compare`; page shows `Liverpool 2–1 Tottenham Hotspur`, venue/outcome lists
  with mid values, and `/` still works.
  Commit: 2a98578
- [x] **T2 – Top bar controls, playback and timeline.**
  Venue A/B selects, outcome buttons with live mid at current t, play/pause, speed
  `[1,10,60,100,300]` default 60, clock formatting (`KO−mm:ss`, `mm:ss`, `45+mm:ss`, `HT mm:ss`,
  `90+mm:ss`, `FT+mm:ss`), event zoom select `[±10m, ±2m, ±30s]`, Full match, two-handle
  window slider (min 30 s gap, drag applies on release, keyboard ±60 s), scrubber with total
  track, current fill/knob/bubble, click/drag seek, arrow keys ±1 s / shift ±60 s; phase bands
  (pre, 1st half, half-time, 2nd half, post) and score stretch segments under the bar.
  Human verifier: play advances t at chosen speed and stops at window end; dragging range
  narrows charts/clock and pauses; scrubber click/keys seek; phase colors/labels and score
  stretches match match phases.
  Commit: 45188bb

- [x] **T3 – Events sidebar and event zoom.**
  Sidebar event list with "Yellows & subs" toggle (default off), minutes, icons, team
  abbreviations, running goal score; goal rows emphasized; clicking an event stops playback,
  highlights it, sets window to `[event - zoom, event + zoom]` clipped to full window, seeks
  to event, sets 1-min-before reference; Full match restores full window and clears
  reference/selection; zoom select updates. Human verifier: list shows phases and goals by
  default; toggle reveals yellows/subs (no `_OFF` rows); clicking Goal at 70' zooms timeline
  to ±10 min, seeks, and marks liquidity reference; Full match restores all.
  Commit: ade3bb9

- [x] **T4 – Order books: controls, depth curves, ladder and bid/ask bar.**
  Controls: Order book ladder checkbox (checked), Depth range select (`Mid ±5¢`, `Mid ±10¢`
  default, `Mid ±25¢`, `0–100¢`, `5–95¢`, `10–90¢`), Heatmap 0–100¢ checkbox. Two venue
  panels: cumulative shares step area (bid/ask filled, auto x domain around both mids or
  fixed range; shared per-panel y max over visible curves incl. reference * 1.08), dotted
  reference curves when `ref` set, legend caption; top-9 ask rows reversed + mid row
  ("No two-sided book" when null) + top-9 bid rows with price/shares/cumulative and
  intensity bars; bid/ask % bar from top-9 sums; ladders hidden when checkbox off.
  Human verifier: ladder/depth values at a sampled second equal parquet book; range select
  changes x domain; dotted "1 min before event" curves appear after clicking an event;
  checkbox hides/shows ladder.
  Commit: e1aa830

- [x] **T5 – Liquidity heatmap canvas pair.**
  Toggle shows two venue heatmap cards; y range auto from event window mids ±8 clipped to
  0–100, or full 0–100 when Heatmap 0–100¢ checked; x maps full current window to canvas
  columns; per-second per-cent notional from both sides with log-scaled alpha (bids green
  below mid, asks red at/above mid), mid line, current-time vertical line, price labels and
  caption. Human verifier: enabling heatmap shows green/red density bands that redraw on
  range change; checking 0–100 turns labels to 0¢..100¢; scrubbing moves current line.
  Commit: 026b4db
- [x] **T6 – Metric line charts (price, spread, liquidity, slippage).**
  Paired panels per venue: best ask/mid/best bid; spread (touch); liquidity within 5¢;
  buy slippage and sell slippage for $10/$100/$1,000. Shared x = current window, phase-based
  clock ticks, y domain per metric pair computed across both venues/window (price quantiles
  clipped 0..100 ±1; spread/liquidity/slippage 0..98th percentile * 1.15; guard zero),
  muted full-context line, colored line clipped to `t`, glowing head dot, current vertical
  line, goal vertical dashed lines; header readout per series at t (`n/a` / `✕ can't fill`
  for slippage); slippage-side ✕ marks row along top; liquidity dotted horizontal line +
  `1 min before: $X` label when reference exists.
  Human verifier: all 4 chart rows render for both venues; readouts match parquet-derived
  values at sampled t; slippage switches to ✕ can't fill where unfillable; goal lines align;
  event click shows liquidity reference label.
  Commit: 0b25e09

- [x] **T7 – Theme pass matching claude.html.**
  Visual system matching claude.html: light default and dark via `prefers-color-scheme`
  (css tokens in constants), titles/headings Bricolage Grotesque, data/controls JetBrains
  Mono, body Merriweather (bundle local fonts or documented fallback), card surfaces, sticky
  top bar, sticky sidebar on desktop, responsive stacking under 768px, polished existing
  link. Human verifier: comparison page reads as the same design as claude.html in light and
  dark system themes; all colors live in constants; no layout overflow at ~390px and 1280px.
  Commit: 7d58d3e

- [x] **T8 – Export video.**
  Export bar in title row: lengths 15/30/60 s (default 30), Export video button, Save button
  after ready, status message; WebCodecs VideoEncoder + `mp4-muxer` dependency (new dep only
  here) at 10 fps over current window (start..end), snapshot whole page per frame via DOM
  clone + inline styles + canvas->image + SVG foreignObject->canvas, square-ish capped
  resolution, mux AVC mp4, progress `Rendering i/N`, Cancel, restore time after export,
  unsupported-browser message. Human verifier: in desktop Chromium export of 15 s completes
  and Save downloads a playable mp4; Cancel aborts and status reports; unsupported browser
  shows guidance without crashing.
  Commit: a281a5d

- [x] **T9 – Verification pass, docs and final fixes.**
  Agent-browser checks for all flows (routing, outcomes, playback, range, events, ladder,
  heatmap, charts, theme, export), typecheck/build, README comparison route mention, verify
  ER diagram unchanged/absent; fix any defects found. Human verifier: `bun run typecheck`,
  `bun run build` pass; README documents `/compare`; browser smoke shows no console errors.
  Commit: a5c70af

## Key constants / config

Web (`shared/constants.ts`):

- Default game `liverpool-vs-tottenham`; default venues A `polymarket`, B `hyperliquid`.
- Speeds `[1, 10, 60, 100, 300]`, default speed `60`; default paused at kickoff `t = 1800`.
- Zoom options `600, 120, 30` seconds, default `600`; min window span `30` s.
- Depth ranges: `mid5`, `mid10` (default), `mid25` labels `Mid ±5¢/10¢/25¢`, fixed `0–100¢`,
  `5–95¢`, `10–90¢`.
- Heatmap bins `1¢`, default auto range; canvas reference width `700` / height `200`.
- Chart height `200`, x-axis left `52`, right inset `6`, bottom `22`; pairs 2 columns desktop.
- Slippage sizes `[10, 100, 1000]` USD; liquidity radius 5¢.
- Export fps `10`; lengths `[15, 30, 60]`, default `30`; max width `1920`, max area `8e6` px;
  bitrate `6e6`; codec `avc1.640033`; keyframe every 30 frames.
- Comparison palette tokens: light bg `#fafafa`, card `#fff`, fg `#18181b`, muted `#52525b`,
  line `#e4e4e7`, grid `#e5e7eb`, accent `#0f766e`, A `#0284c7`, B `#d97706`,
  bid `#0d9488`, ask `#e11d48`, series `#7c3aed/#65a30d/#ea580c`; dark equivalents per
  claude.html (`#18181b`, `#27272a`, `#e4e7`, etc.); phase colors green/yellow/red.
- Typography: heading Bricolage Grotesque 600, mono JetBrains Mono 400/700, body Merriweather
  300/700.

## Notes and risks

- Main lacks `apps/web` until spec 001 is merged; branch is stacked on
  `spec/001-soccer-depth-visualizer-v2` and PR targets `main` (see ADR 0002).
- Export via SVG foreignObject requires all styles inlined and can fail on external font
  CORS; local bundled fonts avoid this. WebCodecs availability varies by browser.
- Full depth parquet has up to ~130 levels/side; rendering all levels per frame must stay
  efficient (cache per-second indexes and precompute heatmap bins on redraw).
- Slippage semantics differ (parquet relative to touch vs claude from mid); conversion is
  done in shared metric accessors so charts and readouts agree.
