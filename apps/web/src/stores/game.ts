import { defineStore } from 'pinia'
import { computed, ref, shallowRef } from 'vue'
import { DEFAULT_OUTCOME } from '../shared/constants'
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
      if (games.value.length > 0) {
        await selectGame(games.value[0].slug)
      }
    } catch (err) {
      error.value = errorMessage(err)
    } finally {
      loadingIndex.value = false
    }
  }

  async function selectGame(slug: string): Promise<void> {
    if (selectedSlug.value === slug && meta.value?.game === slug) return

    selectedSlug.value = slug
    outcome.value = DEFAULT_OUTCOME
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
