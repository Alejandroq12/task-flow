import { createElement, type ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

/**
 * A QueryClient for a single test: no retries, so failure cases settle at
 * once, and no cache shared with other tests.
 */
export function createTestQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  })
}

/**
 * A fresh client plus a `wrapper` that provides it, for `renderHook` and
 * `render`. Keep the client to seed or inspect the cache in assertions.
 */
export function createQueryWrapper(queryClient = createTestQueryClient()) {
  function wrapper({ children }: { children: ReactNode }) {
    return createElement(QueryClientProvider, { client: queryClient }, children)
  }
  return { queryClient, wrapper }
}
