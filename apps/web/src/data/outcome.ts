import { DATA_BASE } from "../shared/constants";
import type { Outcome, ProcessedRow } from "../shared/types";
import { readParquet } from "./parquet";

function numbers(value: unknown): number[] | null {
  if (!Array.isArray(value)) return null;
  return value.map((item) => Number(item));
}

function num(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  return Number(value);
}

function normalize(row: Record<string, unknown>): ProcessedRow {
  return {
    t: Number(row.t),
    venue: Number(row.venue),
    mid_c: num(row.mid_c),
    best_bid_c: num(row.best_bid_c),
    best_ask_c: num(row.best_ask_c),
    spread_10_c: num(row.spread_10_c),
    buy_slip_10_c: num(row.buy_slip_10_c),
    buy_slip_100_c: num(row.buy_slip_100_c),
    buy_slip_1000_c: num(row.buy_slip_1000_c),
    sell_slip_10_c: num(row.sell_slip_10_c),
    sell_slip_100_c: num(row.sell_slip_100_c),
    sell_slip_1000_c: num(row.sell_slip_1000_c),
    liq_5c_usd: num(row.liq_5c_usd),
    bid_px_micros: numbers(row.bid_px_micros),
    bid_sz_micros: numbers(row.bid_sz_micros),
    ask_px_micros: numbers(row.ask_px_micros),
    ask_sz_micros: numbers(row.ask_sz_micros),
  };
}

/** Load and normalize one processed outcome parquet file. */
export async function loadOutcome(
  slug: string,
  outcome: Outcome,
): Promise<ProcessedRow[]> {
  const rows = await readParquet(`${DATA_BASE}/${slug}/${outcome}.parquet`);
  return rows.map(normalize);
}
