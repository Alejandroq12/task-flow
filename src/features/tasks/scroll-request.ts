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

/** Returns true, and clears the request, when `id` is the task to scroll to. */
export function consumeScrollRequest(id: string): boolean {
  if (pending?.id !== id) return false
  const isFresh = Date.now() - pending.requestedAt < REQUEST_TTL_MS
  pending = null
  return isFresh
}
