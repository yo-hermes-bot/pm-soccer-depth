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
