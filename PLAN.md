# plan

## intro
i want to visualize how prediction market orderbook depth behaves during soccer match. this is shown as an animation of how the various metrics evolve by time.

##  so i have: 
1. orderbook data across 8 prediction market venues - schema `docs/parquet.md` - data in `data/ingested_data/book_*.parquet`, config to map data to match `data/ingest_config`
2. match event timeline from premier league website - `data/timeline` 

### data schema:

#### orderbook:
1. `ts_exchange_ms` - `Int64` - timestamp on venue
2. `ts_recv_ms` - `Int64` - timestamp on ingester - drop
3. `venue` - `Utf8[hyperliquid|polymarket|pascal|pred|tiprun|magicmarkets|limitless]` - venue
4. `instrument` - `Utf8` - instrument - map with config for match
5. `seq` - `Int64` - drop
6. `best_bid_micros` - `Int64` - drop
7. `best_ask_micros` - `Int64` - drop
8. `bids` - full depth `List<Struct<price:Int64,size:Int64>>` 
9. `asks` - full depth `List<Struct<price:Int64,size:Int64>>`

## architecture
1. typescript bun vue - for frontend - modular feature design sliced architecture
  -  a constants file should have all defaults (colors, values, starting defaults etc), so it can be quickly hotswapped. 
2. d3.js - for charts
3. uv polars python scripts - for data prep - no need backend imo, since data is static

## drilldown

### data perp
1. i think we should bucket the data we have into buckets of 1 second. so for each game, we potentially have 10800 buckets.
2. `bucket = floor(t/1000)`; `value = last snapshot` at or before bucket end (forward fill)
3. we simply take snapshot, rather than any aggregation
4. we store data as ` (sec, venue, mid, best_bid, best_ask, spread, liq_5c, slip_buy_10/100/1000, slip_sell_10/100/1000, bids[], asks[])`
5. we also compute an aggregation across all venues - shows total liquidity
6. data stored as `data/processed/<game>/<outcome>.parquet` + one `meta.json`

### frontend
1:3 panes split: 
1. left pane - match metadata, timeline of events 
2. right pane - data viz pane

#### left pane: 
1. match header - also match selector
1. match metadata - home team, away team, date
2. match state indicator- [pre kick off, first half, half time, second half, post match]
2. collapsible timeline of events 
  - clicking timeline event will narrow around this event 
  - from -10 min to +10 min of the event
3. list of prediction markets 
  - click hides/shows on data pane. 
  - can also be dragged and dropped to arrange the order of stacking the data. 
4. reset button - reset to default state
5. x domain control for liquidity depth

#### right pane 

##### has top bar 
  1. play button - replays animation
  2. speed dropdown - animation speed - default 100x - 100 match seconds per second
  3. slider - with indicatior on game events, colored phases
    - slider progress of animation
    - on drill down - only on the event +-10 min - exit via event or x button
  4. home - draw - outcome - toggle choosing asset

#### glossary 
popup showing definitions of metrics

#### notification and warning section
footer - notify where there are data issues

##### data section
  1. liquidity depth - visualize current snapshot - $ price vs $ liquidity 
  - on event drill show, adds dotted line on median of all values from start of drill down to before the event
  - log toggle
  - x domain - +-5c, +-10c, +-15c, +-20c, full[0:100], bounded[5:95]
  2. buy slippage - walk line chart - best bid ref - visualize the slippage on executing 10, 100, 1000 $ buys - timestamp vs $ slippage - x if unfillable
  3. sell slippage - walk line chart - best ask ref - visulize the slippage on executing 10, 100, 1000 $ sells - timestamp vs $ slippage - x if unfillable
  4. spread - walk line chart - spread between 10$ buy and 10$ sell - timestamp vs cent spread
  5. liquidity - walk line chart - liquidity within 5c of midpoint - timestamp vs $ liquidity - ` Σ(price × size) of all levels with |price − mid| ≤ 5c`
  6. price - walk line chart - midpoint - timestamp vs cent price - `mid = (best_bid + best_ask) / 2`
  7. table - values at current slider
    - not fillable if buy and sell impossible

  liquidity depth - live
  line chart - full line faded, bright segment upto slider time, moving dot

## some decisions
1. ignore brentford game
2. mark near dead venues (pred, limitless) as low data and hide by default [warn]
3. only focus on money line and yes markets
4. aggregation:
  1. depth - stacked sum 
  2. liquidity - sum
  3. price - liquidity weight mid
  4. ignore spread and buy/sell slippage
5. venue side timestamp as source of truth, wall clock for minutes, event timeline for event timestamp
6. data only between `KO−30 min → FT+30 min`
7. sxbet - fallback to ts_recv_ms [warn]
8. limitless - draw not ingested [warn]

## open questions

1. snapshot schema ? is it better to store [timestamp: {exchanges}] or [exchange: {timestamps}] - go for rows

## future stuff

[ ] - limitless fix draw ingesting
[ ] - sxbet has no ts_exchange_ms
[ ] - show no of moneyline too
[ ] - staleness cap (limitless last update was 42 mins ago)
[ ] - player id to player map for events
[ ] - liquidity heatmap
