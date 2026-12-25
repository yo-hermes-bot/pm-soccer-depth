export type Outcome = 'home' | 'draw' | 'away'

export interface GameSummary {
  slug: string
  match_id: number
  home_team: string
  away_team: string
}

export interface ProcessedIndex {
  games: GameSummary[]
}

export interface VenueMeta {
  index: number
  slug: string
  label: string
  low_data: boolean
  instruments: Partial<Record<Outcome, string>>
  outcomes_available: Record<Outcome, boolean>
  notes: string[]
}

export interface MatchEvent {
  ts_iso: string
  t_sec: number
  minute: number
  period: string
  type: string
  tag: string
  team_id: string | null
  team_name: string | null
  side: 'home' | 'away' | null
  label: string
  player_id: string | null
  home_score: number
  away_score: number
}

export interface FinalScore {
  home: number
  away: number
}

export interface PhaseSeconds {
  kickoff_sec: number | null
  half_time_sec: number | null
  second_half_sec: number | null
  full_time_sec: number | null
}

export interface ScoreStretchMeta {
  from_sec: number
  to_sec: number
  home: number
  away: number
}

export interface GameMeta {
  game: string
  match_id: number
  home_team: string
  away_team: string
  date: string
  kickoff: string
  fulltime: string
  window_start: string
  window_end: string
  n_seconds: number
  final_score: FinalScore
  phases: PhaseSeconds
  venues: VenueMeta[]
  team_names: Record<string, string>
  events: MatchEvent[]
  score_stretches: ScoreStretchMeta[]
  warnings: string[]
}

export interface BookRow {
  t: number
  venue: number
  mid_c: number | null
  best_bid_c: number | null
  best_ask_c: number | null
  touch_spread_c: number | null
  spread_10_c: number | null
  buy_slip_10_c: number | null
  buy_slip_100_c: number | null
  buy_slip_1000_c: number | null
  sell_slip_10_c: number | null
  sell_slip_100_c: number | null
  sell_slip_1000_c: number | null
  buy_slip_from_mid_10_c: number | null
  buy_slip_from_mid_100_c: number | null
  buy_slip_from_mid_1000_c: number | null
  sell_slip_from_mid_10_c: number | null
  sell_slip_from_mid_100_c: number | null
  sell_slip_from_mid_1000_c: number | null
  last_update_age_s: number | null
  n_bid_levels: number | null
  n_ask_levels: number | null
  liq_5c_usd: number | null
  bid_px_micros: bigint[] | null
  bid_sz_micros: bigint[] | null
  ask_px_micros: bigint[] | null
  ask_sz_micros: bigint[] | null
  heat_bins_bid_usd: number[] | null
  heat_bins_ask_usd: number[] | null
}

export interface OutcomeFrame {
  slug: string
  outcome: Outcome
  rows: BookRow[]
  rowCount: number
}
