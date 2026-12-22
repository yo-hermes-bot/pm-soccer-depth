/** Shapes of the prep output consumed by the app. */

export type Outcome = "home" | "draw" | "away";

export interface GameIndexEntry {
  slug: string;
  match_id: number;
  home_team: string;
  away_team: string;
}

export interface GameIndex {
  games: GameIndexEntry[];
}

export interface VenueMeta {
  index: number;
  slug: string;
  label: string;
  low_data: boolean;
  instruments: Partial<Record<Outcome, string>>;
  notes: string[];
}

export interface EventMeta {
  ts_iso: string;
  t_sec: number;
  minute: number | null;
  period: string | null;
  type: string;
  tag: string | null;
  team_id: string | null;
  team_name: string | null;
  side: "home" | "away" | null;
  label: string;
  player_id: string | null;
}

export interface GameMeta {
  game: string;
  match_id: number;
  home_team: string;
  away_team: string;
  date: string;
  kickoff: string;
  fulltime: string;
  window_start: string;
  window_end: string;
  n_seconds: number;
  final_score: { home: number; away: number };
  venues: VenueMeta[];
  team_names: Record<string, string>;
  events: EventMeta[];
  warnings: string[];
}

/** One row of data/processed/<game>/<outcome>.parquet. */
export interface ProcessedRow {
  t: number;
  venue: number;
  mid_c: number | null;
  best_bid_c: number | null;
  best_ask_c: number | null;
  spread_10_c: number | null;
  buy_slip_10_c: number | null;
  buy_slip_100_c: number | null;
  buy_slip_1000_c: number | null;
  sell_slip_10_c: number | null;
  sell_slip_100_c: number | null;
  sell_slip_1000_c: number | null;
  liq_5c_usd: number | null;
  bid_px_micros: number[] | null;
  bid_sz_micros: number[] | null;
  ask_px_micros: number[] | null;
  ask_sz_micros: number[] | null;
}

export interface BookLevel {
  price: number;
  size: number;
}

export interface VenueBook {
  venue: string;
  bids: BookLevel[];
  asks: BookLevel[];
}
