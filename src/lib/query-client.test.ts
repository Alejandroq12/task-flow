import { describe, expect, it } from 'vitest'
import { ClientError } from 'graphql-request'
import { queryClient, shouldRetry } from '@/lib/query-client'

const clientError = (status: number) =>
  new ClientError(
    { status, headers: new Headers(), body: '' },
    { query: 'query Tasks { tasks { id } }' },
  )

describe('shouldRetry', () => {
  it('retries a network failure once', () => {
    const error = new TypeError('Failed to fetch')
    expect(shouldRetry(0, error)).toBe(true)
    expect(shouldRetry(1, error)).toBe(false)
  })

  it('retries server errors', () => {
    expect(shouldRetry(0, clientError(502))).toBe(true)
  })

  it('retries request timeouts and rate limiting', () => {
    expect(shouldRetry(0, clientError(408))).toBe(true)
    expect(shouldRetry(0, clientError(429))).toBe(true)
  })

  it('stops retrying server errors after one retry', () => {
    expect(shouldRetry(1, clientError(503))).toBe(false)
  })

  it('does not retry GraphQL errors or client errors', () => {
    expect(shouldRetry(0, clientError(200))).toBe(false)
    expect(shouldRetry(0, clientError(401))).toBe(false)
    expect(shouldRetry(0, clientError(404))).toBe(false)
  })
})

describe('queryClient', () => {
  it('retries queries through shouldRetry and keeps them fresh for 30 seconds', () => {
    const { queries } = queryClient.getDefaultOptions()
    expect(queries?.retry).toBe(shouldRetry)
    expect(queries?.staleTime).toBe(30_000)
  })

  it('does not retry mutations, so a create is never sent twice', () => {
    // Left unset, TanStack Query does not retry a mutation at all.
    expect(queryClient.getDefaultOptions().mutations?.retry).toBeUndefined()
  })
})
