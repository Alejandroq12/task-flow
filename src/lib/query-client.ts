import { QueryClient } from '@tanstack/react-query'
import { ClientError } from 'graphql-request'

const MAX_QUERY_RETRIES = 1

/** 4xx statuses that report a passing condition rather than a bad request. */
const TRANSIENT_CLIENT_STATUSES = new Set([408, 429])

/** Cap on the wait before a retry, matching TanStack Query's own default. */
const MAX_RETRY_DELAY_MS = 30_000

/**
 * How long the server asked to wait, in milliseconds, from a Retry-After
 * header in seconds or as an HTTP date; null when it gave no usable value.
 */
function retryAfterMs(error: Error): number | null {
  if (!(error instanceof ClientError)) return null
  const header = error.response.headers.get('retry-after')?.trim()
  if (header === undefined || header === '') return null
  if (/^\d+$/.test(header)) return Number(header) * 1000
  // Every HTTP date names its weekday and month. Without this check the
  // lenient Date.parse reads values such as "1.5" or "-5" as dates long
  // past, which would mean retrying at once instead of backing off.
  if (!/[a-z]{3}/i.test(header)) return null
  const at = Date.parse(header)
  return Number.isNaN(at) ? null : Math.max(at - Date.now(), 0)
}

/**
 * Retry only failures that may pass on a second try: network errors, 5xx
 * responses, timeouts (408) and rate limiting (429), unless Retry-After asks
 * for a longer wait than `retryDelay` allows. GraphQL errors and other 4xx
 * responses (bad input, expired token) would fail the same way again, so they
 * surface immediately.
 */
export function shouldRetry(failureCount: number, error: Error): boolean {
  if (failureCount >= MAX_QUERY_RETRIES) return false
  // Asked to come back later than the longest retry wait: a retry within it
  // would be refused again, so report the failure now.
  const wait = retryAfterMs(error)
  if (wait !== null && wait > MAX_RETRY_DELAY_MS) return false
  if (error instanceof ClientError) {
    const { status } = error.response
    return status >= 500 || TRANSIENT_CLIENT_STATUSES.has(status)
  }
  return true
}

/**
 * Wait before retry `failureCount`: TanStack Query's exponential backoff
 * (1 s, 2 s, 4 s…), unless a 429 or 503 said how long to back off, as the
 * proxy passes on from the API. Retrying sooner would only be refused again.
 */
export function retryDelay(failureCount: number, error: Error): number {
  const requested = retryAfterMs(error)
  return Math.min(requested ?? 1000 * 2 ** failureCount, MAX_RETRY_DELAY_MS)
}

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: shouldRetry,
      retryDelay,
    },
  },
})
