import { GAME_QUERY_PARAM, OUTCOME_QUERY_PARAM, TIME_QUERY_PARAM } from './constants'
import type { GameMeta, GameSummary, Outcome } from './types'

export interface RouteState {
  game?: string
  outcome?: Outcome
  t?: number
}

export interface RouteStateUpdate {
  game?: string | null
  outcome?: Outcome | null
  t?: number | null
}

export function parseOutcomeParam(value: string | null | undefined): Outcome | undefined {
  if (value === 'home' || value === 'draw' || value === 'away') return value
  return undefined
}

export function parseTimeParam(value: string | null | undefined): number | undefined {
  if (value == null || value.trim() === '') return undefined
  const parsed = Number(value)
  if (!Number.isFinite(parsed) || parsed < 0) return undefined
  return Math.round(parsed)
}

export function readRouteState(search?: string): RouteState {
  const params = new URLSearchParams(
    search ?? (typeof window === 'undefined' ? '' : window.location.search),
  )
  const game = params.get(GAME_QUERY_PARAM)
  return {
    game: game ? game : undefined,
    outcome: parseOutcomeParam(params.get(OUTCOME_QUERY_PARAM)),
    t: parseTimeParam(params.get(TIME_QUERY_PARAM)),
  }
}

export function writeRouteState(update: RouteStateUpdate): void {
  if (typeof window === 'undefined') return
  const url = new URL(window.location.href)
  let changed = false
  const setParam = (name: string, value: string | null | undefined): void => {
    if (value == null) return
    if (url.searchParams.get(name) !== value) {
      url.searchParams.set(name, value)
      changed = true
    }
  }
  setParam(GAME_QUERY_PARAM, update.game)
  setParam(OUTCOME_QUERY_PARAM, update.outcome)
  setParam(
    TIME_QUERY_PARAM,
    update.t == null || !Number.isFinite(update.t)
      ? undefined
      : String(Math.max(0, Math.round(update.t))),
  )
  if (!changed) return
  window.history.replaceState(
    window.history.state,
    '',
    `${url.pathname}${url.search}${url.hash}`,
  )
}

export function routeHref(path: string, state: RouteStateUpdate, search?: string): string {
  const params = new URLSearchParams(
    search ?? (typeof window === 'undefined' ? '' : window.location.search),
  )
  if (state.game) params.set(GAME_QUERY_PARAM, state.game)
  if (state.outcome) params.set(OUTCOME_QUERY_PARAM, state.outcome)
  if (state.t != null && Number.isFinite(state.t)) {
    params.set(TIME_QUERY_PARAM, String(Math.max(0, Math.round(state.t))))
  }
  const query = params.toString()
  return query ? `${path}?${query}` : path
}

export function resolveRouteGame(
  games: GameSummary[],
  requested: string | undefined,
  fallbackSlug?: string | null,
): string | null {
  if (requested && games.some((game) => game.slug === requested)) return requested
  if (fallbackSlug && games.some((game) => game.slug === fallbackSlug)) return fallbackSlug
  return games[0]?.slug ?? null
}

export function kickoffSec(meta: GameMeta | null | undefined): number {
  const event = meta?.events.find((item) => item.type === 'FIRST_HALF_START')
  if (!event || !Number.isFinite(event.t_sec) || event.t_sec < 0) return 0
  return Math.round(event.t_sec)
}

export function resolveStartSec(meta: GameMeta, requestedT: number | undefined): number {
  const maxT = Math.max(0, meta.n_seconds - 1)
  const start = requestedT == null ? kickoffSec(meta) : requestedT
  return Math.min(maxT, Math.max(0, Math.round(start)))
}
