import { defineStore } from 'pinia'
import { computed, ref, shallowRef } from 'vue'
import { DEFAULT_OUTCOME } from '../shared/constants'
import {
  readRouteState,
  resolveRouteGame,
  resolveStartSec,
  writeRouteState,
} from '../shared/urlState'
import { loadGameMeta, loadProcessedIndex } from '../data/gameLoader'
import { outcomeLoader } from '../data/parquetLoader'
import type { GameMeta, GameSummary, Outcome, OutcomeFrame } from '../shared/types'

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

export const useGameStore = defineStore('game', () => {
  const games = ref<GameSummary[]>([])
  const selectedSlug = ref<string | null>(null)
  const meta = ref<GameMeta | null>(null)
  const outcome = ref<Outcome>(DEFAULT_OUTCOME)
  const startSec = ref(0)
  const book = shallowRef<OutcomeFrame | null>(null)

  const loadingIndex = ref(false)
  const loadingMeta = ref(false)
  const loadingBook = ref(false)
  const error = ref<string | null>(null)

  let metaRequest = 0
  let bookRequest = 0

  const selectedGame = computed(
    () => games.value.find((game) => game.slug === selectedSlug.value) ?? null,
  )

  async function loadGames(): Promise<void> {
    loadingIndex.value = true
    error.value = null
    try {
      const index = await loadProcessedIndex()
      games.value = index.games
      const route = readRouteState()
      const slug = resolveRouteGame(index.games, route.game)
      if (slug) {
        await selectGame(slug, { outcome: route.outcome, t: route.t })
      }
    } catch (err) {
      error.value = errorMessage(err)
    } finally {
      loadingIndex.value = false
    }
  }

  async function selectGame(
    slug: string,
    start?: { outcome?: Outcome; t?: number },
  ): Promise<void> {
    if (selectedSlug.value === slug && meta.value?.game === slug) return

    selectedSlug.value = slug
    outcome.value = start?.outcome ?? DEFAULT_OUTCOME
    startSec.value = 0
    writeRouteState({ game: slug, outcome: outcome.value })
    meta.value = null
    book.value = null
    error.value = null

    const currentMetaRequest = ++metaRequest
    const currentBookRequest = ++bookRequest
    loadingBook.value = false

    loadingMeta.value = true
    try {
      const nextMeta = await loadGameMeta(slug)
      if (currentMetaRequest !== metaRequest) return
      meta.value = nextMeta
      startSec.value = resolveStartSec(nextMeta, start?.t)
      writeRouteState({ t: startSec.value })
    } catch (err) {
      if (currentMetaRequest === metaRequest) error.value = errorMessage(err)
      return
    } finally {
      if (currentMetaRequest === metaRequest) loadingMeta.value = false
    }

    if (currentBookRequest !== bookRequest) return
    await loadOutcome(outcome.value)
  }

  async function loadOutcome(targetOutcome: Outcome): Promise<void> {
    const slug = selectedSlug.value
    if (!slug) return

    outcome.value = targetOutcome
    writeRouteState({ outcome: targetOutcome })
    const currentBookRequest = ++bookRequest
    loadingBook.value = true
    book.value = null
    try {
      const frame = await outcomeLoader.loadOutcome(slug, targetOutcome)
      if (currentBookRequest !== bookRequest) return
      book.value = frame
    } catch (err) {
      if (currentBookRequest === bookRequest) error.value = errorMessage(err)
    } finally {
      if (currentBookRequest === bookRequest) loadingBook.value = false
    }
  }

  return {
    games,
    selectedSlug,
    selectedGame,
    meta,
    outcome,
    startSec,
    book,
    loadingIndex,
    loadingMeta,
    loadingBook,
    error,
    loadGames,
    selectGame,
    loadOutcome,
  }
})
