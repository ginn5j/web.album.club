import { useState, useEffect, useCallback } from 'react'
import { backend } from '../lib/backends'

export interface RevealState {
  revealed: boolean
  revealedByUserId: string | null
  revealedAt: string | null
}

export interface RevealStateResult extends RevealState {
  markRevealed: (userId: string, revealedAt: string) => void
  error: string | null
}

const NOT_REVEALED: RevealState = { revealed: false, revealedByUserId: null, revealedAt: null }

export function useRealtimeReveal(albumId: string | null): RevealStateResult {
  // Stored with the album it belongs to and ignored for any other. Resetting in
  // an effect instead would leave one render where a newly picked album looks
  // revealed, long enough for DiscussionPage to persist an empty discussion.
  const [stored, setStored] = useState<(RevealState & { albumId: string }) | null>(null)
  const [error, setError] = useState<string | null>(null)

  const state: RevealState =
    stored && stored.albumId === albumId
      ? { revealed: stored.revealed, revealedByUserId: stored.revealedByUserId, revealedAt: stored.revealedAt }
      : NOT_REVEALED

  const markRevealed = useCallback(
    (userId: string, revealedAt: string) => {
      if (!albumId) return
      setError(null)
      setStored({ albumId, revealed: true, revealedByUserId: userId, revealedAt })
    },
    [albumId],
  )

  // Check if already revealed on mount / album change
  useEffect(() => {
    setError(null)
    if (!albumId) return
    let cancelled = false
    backend.storage
      .getRevealForAlbum(albumId)
      .then((reveal) => {
        if (!cancelled && reveal) markRevealed(reveal.userId, reveal.revealedAt)
      })
      .catch((e) => {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Failed to check reveal')
      })
    return () => {
      cancelled = true
    }
  }, [albumId, markRevealed])

  // Realtime subscription — fires when any member reveals
  useEffect(() => {
    if (!albumId || state.revealed) return
    return backend.realtime.subscribeToReveals(albumId, (reveal) => {
      markRevealed(reveal.userId, reveal.revealedAt)
    })
  }, [albumId, state.revealed, markRevealed])

  return { ...state, markRevealed, error }
}
