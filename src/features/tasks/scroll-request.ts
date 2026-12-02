import { useEffect, type RefObject } from 'react'

/**
 * Hands a "scroll to this task" request from the create flow to the card that
 * renders the new task. The create modal closes before the refetched board
 * renders, so the request is kept here until that card mounts.
 */

/** How long a request waits for its card; after that it lapses silently. */
const REQUEST_TTL_MS = 10_000

let pending: { id: string; requestedAt: number } | null = null

export function requestScrollToTask(id: string): void {
  pending = { id, requestedAt: Date.now() }
}

const isFresh = (request: { requestedAt: number }) =>
  Date.now() - request.requestedAt < REQUEST_TTL_MS

/**
 * The id of the task waiting to be scrolled to, without consuming the request,
 * so a collapsed group can open to reveal it. Null when none is pending.
 */
export function pendingScrollTarget(): string | null {
  return pending !== null && isFresh(pending) ? pending.id : null
}

/** Returns true, and clears the request, when `id` is the task to scroll to. */
export function consumeScrollRequest(id: string): boolean {
  if (pending?.id !== id) return false
  const fresh = isFresh(pending)
  pending = null
  return fresh
}

/**
 * Scrolls the card or row in `ref` to the middle of its scroll container when
 * it renders the task the create flow asked to reveal; does nothing otherwise.
 */
export function useScrollToRequestedTask(id: string, ref: RefObject<Element | null>): void {
  useEffect(() => {
    if (consumeScrollRequest(id)) {
      ref.current?.scrollIntoView({ block: 'center', inline: 'nearest' })
    }
  }, [id, ref])
}
