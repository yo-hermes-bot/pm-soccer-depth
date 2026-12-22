# Parquet data (`orders_*.parquet`, `book_*.parquet`)

- Two datasets, one row per `BookSnapshot` that reaches feed fan-out (v2: after dedupe, below):
  - **Bot** (`crab-arb`, `runtime.parquet_enabled`, default on): JSON schema, top-20 levels/side, `orders_*` files.
  - **Ingest** (`crab-ingest`, always on): schema v2 native lists, full depth, `book_*` files (spec/017, ADR-0019).
- Source of truth: `src/sinks/mod.rs` — `record_batch_schema()` / `ParquetRecord` / `record_from_snapshot_with_depth()` (bot JSON) and `record_batch_schema_v2()` / `make_record_batch_v2()` / `spawn_parquet_v2()` (ingest v2). No other parquet writers in the repo. Depth is a spawn parameter (`spawn_parquet` = `Some(20)`); the channel carries `BookSnapshot` and the worker converts/stamps (below).

## Files

- Dir: `parquet_dir` config, default `data/parquet/` (`crab-ingest --parquet-dir` overrides).
- Name: `<prefix>YYYYMMDD_HH.parquet` = UTC hour of `ts_recv_ms`; rotated segments append `_001`, `_002`, … Prefix `orders_` (bot) / `book_` (ingest) — never glob-mixed.
- All venues/instruments mixed in the same files, interleaved in arrival order — no partition columns.
- Snappy-compressed, written via parquet-rs 54 `ArrowWriter`.
- Rotation (both workers, `ParquetLimits::default`): segment closes at 10,000 rows, ~8 MiB estimated (`8 * 1024 * 1024`), or 300 s age. Worker flushes every 1,000 rows or 1 s (`BATCH_MAX` / `FLUSH_INTERVAL`). Rotation estimate per row: bot = `bids_json.len() + asks_json.len() + 128`; v2 = `128 + 16 * (bids.len() + asks.len())`.
- Crash semantics: the still-open segment has no parquet footer and is unreadable (may be 0 bytes); closed segments are valid. Restart never truncates: it picks the next free segment number.
- Lossy by design (both): a dropped row is a time gap, not corruption. Bot: bounded channel (8,192) + `ParquetSink` `try_send` (`None` timeout) — rows drop rather than block the hot path. Ingest: bounded **2048** (`INGEST_PARQUET_CHANNEL` in `src/ingest.rs`) + `ParquetSink` `send_timeout(100 ms)` then drop (stall-then-drop, applies a ≤100 ms stall to the sending feed task). Drops counted as metric `channel_drops_parquet` (snapshot/health field `drops_parquet`, health-line token `pq=`; handlers in `src/feeds/mod.rs` `fan_out`); write errors are logged and those rows dropped.
- `ts_recv_ms` caveat: stamped by the **worker** (`now_ms()`) when it receives the snapshot from the channel — not by the parser (`Instant`) and not at fan-out. Queueing/stall time before worker receipt (bot: channel wait; ingest: up to the 100 ms send stall, plus flush batching ≤1 s / 1,000 rows before the row hits disk) is **not** in `ts_recv_ms`; treat it as worker-receipt time, and it selects the filename hour.

## Schema — bot JSON (9 columns, in file order)

| Column | Arrow / parquet type | Nullable | Meaning |
|---|---|---|---|
| `ts_exchange_ms` | Int64 / INT64 | no | Venue timestamp, epoch ms. `0` when the venue sends none (parsers carry last-seen). Can be far behind `ts_recv_ms` for quiet books. |
| `ts_recv_ms` | Int64 / INT64 | no | Local wall clock, epoch ms, stamped by the parquet worker on channel receipt (see caveat above; not the parser's `Instant`). Selects the filename hour. |
| `venue` | Utf8 / BYTE_ARRAY | no | `hyperliquid` \| `polymarket` \| `pascal` \| `pred` \| `tiprun` \| `magicmarkets` \| `limitless` |
| `instrument` | Utf8 / BYTE_ARRAY | no | Venue-specific id, see table below. **Does not include the Yes/No outcome** — see caveat. |
| `seq` | Int64 / INT64 | no | Per-feed-task monotonic counter, +1 per received WS message / REST poll. Not per-instrument, not an exchange sequence. Survives reconnects, resets on restart. Snapshots emitted from one message (Yes+No pair) share the same `seq`. Gaps are normal. |
| `best_bid_micros` | Int64 / INT64 | **yes** | Top bid price in micros; `null` iff bid side empty. Equals first level of `bids_json`. |
| `best_ask_micros` | Int64 / INT64 | **yes** | Top ask price in micros; `null` iff ask side empty. Equals first level of `asks_json`. |
| `bids_json` | Utf8 / BYTE_ARRAY | no | Top-20 bid levels as JSON (below), descending price. `"[]"` when empty. |
| `asks_json` | Utf8 / BYTE_ARRAY | no | Top-20 ask levels as JSON, ascending price. `"[]"` when empty. |

### Units and level JSON

- Fixed-point micros everywhere (ADR-0001): `$1.00 = 1_000_000`. Prices and sizes are integers — divide by `1_000_000` for human units.
- `bids_json` / `asks_json`: JSON array of `[price_micros, size_micros]` pairs, no spaces, hand-built (not serde): `"[[310000,5000000],[309000,4900000]]"`. Parse with any JSON parser; levels beyond top-20 are truncated.

Example row:

```
ts_exchange_ms=1700000000000  ts_recv_ms=1700000000005  venue=hyperliquid
instrument=#609530  seq=42  best_bid_micros=310000  best_ask_micros=311000
bids_json=[[310000,5000000],[309000,1000000]]  asks_json=[[311000,2000000]]
```

## `venue` → `instrument` values

| Venue | `instrument` | Notes |
|---|---|---|
| `hyperliquid` | HIP-4 outcome coin, e.g. `#609530` | Yes/No are separate coins; outcome encoded in the coin id itself. |
| `polymarket` | CLOB token id (decimal string) | Yes/No are separate tokens/instruments. |
| `pascal` | `<EVENT>.<MARKET>`, e.g. `EPL_26DEC13_ARSBOU_ML.ARS` | Virtual Yes/No pair (below). |
| `pred` | Child `market_id`, e.g. `0xa0ea…0200` | Virtual Yes/No pair. |
| `tiprun` | `contract_id` (decimal string) | Virtual Yes/No pair. |
| `magicmarkets` | `{sport}:{event_id}:{bet_type}`, e.g. `fb:evt1:for,h` | Virtual Yes/No pair. |
| `limitless` | Child market `slug`, e.g. `arsenal-1797325222004` | Virtual Yes/No pair. |

### Caveat: Yes/No outcome is not stored (both schemas)

- Snapshot conversion (bot `record_from_snapshot_with_depth()`, v2 `make_record_batch_v2()`) stores only `InstrumentKey.symbol` as `instrument`; the `outcome` (`#yes`/`#no` in display keys) is dropped. (v2 dedupe keys on the full `InstrumentKey` internally, but the outcome still isn't a column — see v2 section.)
- For the five virtual venues, each exchange update emits two consecutive rows — `[Yes, No]` — sharing `venue`, `instrument`, `seq`, and `ts_exchange_ms`. Yes = exchange book as-is; No = complemented book (`price' = 1_000_000 − price`, sides swapped).
- A single row cannot be labelled Yes/No on its own; pair position (even/odd within a run) is only a heuristic, and a dropped row (see lossy note) breaks the pairing. Any replay needing certainty must reconstruct No from Yes by complementing, or a future schema change must add an `outcome` column.

## Reading the files

- Bot `orders_*`: plain flat schema (Int64/Utf8 only) — any parquet reader works; only `bids_json`/`asks_json` need JSON parsing. (Ingest `book_*` v2 is nested lists — next section.)
- Row order in a file = arrival/flush order grouped by `ts_recv_ms` hour, **not** sorted by `ts_exchange_ms` — sort client-side for replay.
- Bot: no dedup — repeated states occur (snapshot + delta both logged; equal-sequence REST repolls re-emitted). Ingest v2: unchanged books are deduped in the worker (below). Virtual No complements are logged as separate rows, they are not exchange-native messages.

```sql
-- illustrative (duckdb)
SELECT ts_recv_ms, ts_exchange_ms, venue, instrument, best_bid_micros, best_ask_micros
FROM read_parquet('data/parquet/orders_*.parquet')
WHERE venue = 'hyperliquid' ORDER BY ts_recv_ms;
```

## Schema v2 — ingest (`book_*.parquet`, spec/017)

- Writer: `spawn_parquet_v2()` / `spawn_parquet_v2_with_limits()` in `src/sinks/mod.rs` (called from `src/ingest.rs`); depth always unlimited — every received level is stored. Same file/rotation/crash rules as bot, prefix `book_`.
- Columns (in file order; first 7 identical in meaning/nullability to bot, `bids_json`/`asks_json` replaced by native lists):

| Column | Arrow / parquet type | Nullable | Meaning |
|---|---|---|---|
| `ts_exchange_ms` | Int64 / INT64 | no | As bot. |
| `ts_recv_ms` | Int64 / INT64 | no | Worker-stamped on receipt (caveat above). |
| `venue` | Utf8 / BYTE_ARRAY | no | As bot. |
| `instrument` | Utf8 / BYTE_ARRAY | no | As bot (no Yes/No outcome). |
| `seq` | Int64 / INT64 | no | As bot. |
| `best_bid_micros` | Int64 / INT64 | **yes** | As bot (first bid level). |
| `best_ask_micros` | Int64 / INT64 | **yes** | As bot (first ask level). |
| `bids` | `List<Struct<price: Int64, size: Int64>>` / LIST | no | All bid levels, descending price, micros. Empty side = zero-length list (`len(bids) = 0`), **never null** (writer sets no nulls on the list/struct/fields). |
| `asks` | `List<Struct<price: Int64, size: Int64>>` / LIST | no | All ask levels, ascending price, micros. Empty side = zero-length list, never null. |

- Dedupe (v2 worker only, `snapshot_dedupe_hash()`): keyed by the full `InstrumentKey` (Yes/No included), storing last `(exchange_ts_ms, FNV-1a hash)` where the hash mixes exchange ts + side lengths + every (price, size) pair on both sides. A snapshot whose ts **and** hash both match the stored entry for its key is skipped (no row); any price/size change → new row. Mirrored Yes/No books have different keys → both kept. Bot path never dedupes.
- Drop semantics: as above — 2048 channel, 100 ms `send_timeout`, then drop + `channel_drops_parquet`++. Under sustained overload rows still drop (counted); lossless is not promised.

```sql
-- illustrative (duckdb): one row per bid level, full depth, no JSON parsing
SELECT ts_recv_ms, ts_exchange_ms, venue, instrument,
       bid.price AS price_micros, bid.size AS size_micros
FROM (SELECT *, unnest(bids) AS bid FROM read_parquet('data/parquet/book_*.parquet'))
WHERE venue = 'hyperliquid'
ORDER BY ts_recv_ms, price_micros DESC;

-- depth per row; empty sides read as len = 0, not null
SELECT venue, instrument, len(bids) AS n_bids, len(asks) AS n_asks, best_bid_micros
FROM read_parquet('data/parquet/book_*.parquet')
WHERE len(bids) > 20;  -- rows the bot schema would have truncated
```

## VPS soak checklist (2-core / 2 GB, operator-run)

- Run `crab-ingest` over a ≥1 h live event (target hardware: 2 cores / 2 GB RAM); health line every `telegram_health_secs` (default 60 s) carries `pq=` (= `channel_drops_parquet` / `drops_parquet`), `pq_rows=` (= `parquet_rows_written`), and `parquet_rows_written=` on the ingest health line (`src/ingest.rs`).
- **Pass thresholds**: `channel_drops_parquet = 0` (`pq=0`) for the whole hour; RSS < 1 GB (e.g. `ps -o rss= -p <pid>` / `/proc/<pid>/status` `VmRSS`); record CPU% and MiB/hour (`du -sh` growth of `book_*.parquet`) in the run notes.
- If drops appear: first check CPU% (clone/drain waste is the spec/016-sanctioned deferred refactor trigger, ADR-0019); persistent drops after that trigger the deferred diff-only/disk-spool follow-up — not a config knob.

## Not logged

- No trades, fills, signals, balances, or run/config metadata (no run id, binary version, or subscribed-instrument list in the files).
- Snapshots rejected before fan-out (e.g. HL crossed book invalidated, Poly price-change before first book, Limitless version-rule drops) never reach parquet.
- Bot only: levels beyond the top 20 per side. Ingest v2 stores all received levels, but unchanged-book repeats are deduped (above) and dropped rows (timeout/write errors) are absent — see lossy note.
