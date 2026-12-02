import { QueryClient } from '@tanstack/react-query'
import { ClientError } from 'graphql-request'

const MAX_QUERY_RETRIES = 1

/**
 * Retry only failures that may pass on a second try: network errors and 5xx
 * responses. GraphQL errors and 4xx responses (bad input, expired token)
 * would fail the same way again, so they surface immediately.
 */
export function shouldRetry(failureCount: number, error: Error): boolean {
  if (failureCount >= MAX_QUERY_RETRIES) return false
  if (error instanceof ClientError) return error.response.status >= 500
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
