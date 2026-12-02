import { QueryClient } from '@tanstack/react-query'
import { ClientError } from 'graphql-request'

const MAX_QUERY_RETRIES = 1

/** 4xx statuses that report a passing condition rather than a bad request. */
const TRANSIENT_CLIENT_STATUSES = new Set([408, 429])

/**
 * Retry only failures that may pass on a second try: network errors, 5xx
 * responses, timeouts (408) and rate limiting (429). GraphQL errors and other
 * 4xx responses (bad input, expired token) would fail the same way again, so
 * they surface immediately.
 */
export function shouldRetry(failureCount: number, error: Error): boolean {
  if (failureCount >= MAX_QUERY_RETRIES) return false
  if (error instanceof ClientError) {
    const { status } = error.response
    return status >= 500 || TRANSIENT_CLIENT_STATUSES.has(status)
  }
  return true
}

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: shouldRetry,
    },
  },
})
