# plan

## intro
i want to visualize how prediction market orderbook depth behaves during soccer match. this is shown as an animation of how the various metrics evolve by time.

##  so i have: 
1. orderbook data across 8 prediction market venues - schema `docs/parquet.md` - data in `data/ingested_data`, config to map data to match `data/ingest_config`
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
1. vue - for frontend
2. d3.js - for charts
3. uv polars python scripts - for data prep - no need backend imo, since data is static

## drilldown

### data perp
1. i think we should bucket the data we have into buckets of 1 second. so for each game, we potentially have 10800 buckets.
2. we simply take snapshot, rather than any aggregation
3. we store data
4. we also compute an aggregation across all venues - shows total liquidity

### frontend
1:3 panes split: 
1. left pane - match metadata, timeline of events 
2. right pane - data viz pane

#### left pane: 
1. match metadata - home team, away team, date
2. collapsible timeline of events 
  - clicking timeline event will narrow around this event 
  - from -10 min to +10 min of the event
3. list of prediction markets 
  - click hides/shows on data pane. 
  - can also be dragged and dropped to arrange the order of stacking the data. 
4. reset button - reset to default state

#### right pane 

##### has top bar 
  1. play button - replays animation
  2. speed dropdown - animation speed - default 100x - 100 seconds per second
  3. slider - with indicatior on game events
    - slider progress of animation
  4. home - draw - outcome - toggle choosing asset

#### glossary 
popup showing definitions of metrics

#### notification and warning section
footer - notify where there are data issues

##### data section
  1. liquidity depth - visualize current snapshot - $ price vs $ liquidity 
    - on event drill show, adds dotted line on median of all values from start of drill down to before the event
  2. buy slippage - walk line chart - visualize the slippage on executing 10, 100, 1000 $ buys - timestamp vs $ slippage 
  3. sell slippage - walk line chart - visulize the slippage on executing 10, 100, 1000 $ sells - timestamp vs $ slippage
  4. spread - walk line chart - spread between 10$ buy and 10$ sell - timestamp vs cent spread
  5. liquidity - walk line chart - liquidity within 5c of midpoint - timestamp vs $ liquidity
  6. price - walk line chart - midpoint - timestamp vs cent price 
  7. table - value at current slider

## open questions

1. snapshot schema ? is it better to store [timestamp: {exchanges}] or [exchange: {timestamps}]
2.
