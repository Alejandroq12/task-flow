import { afterEach, describe, expect, it, vi } from 'vitest'
import { ClientError } from 'graphql-request'
import { queryClient, retryDelay, shouldRetry } from '@/lib/query-client'

const clientError = (status: number, headers: HeadersInit = {}) =>
  new ClientError(
    { status, headers: new Headers(headers), body: '' },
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

  it('gives up at once when Retry-After asks for more than 30 seconds', () => {
    expect(shouldRetry(0, clientError(429, { 'Retry-After': '120' }))).toBe(false)
    expect(shouldRetry(0, clientError(503, { 'Retry-After': '30' }))).toBe(true)
  })

  it('does not retry GraphQL errors or client errors', () => {
    expect(shouldRetry(0, clientError(200))).toBe(false)
    expect(shouldRetry(0, clientError(401))).toBe(false)
    expect(shouldRetry(0, clientError(404))).toBe(false)
  })
})

describe('retryDelay', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('backs off exponentially without a Retry-After header', () => {
    expect(retryDelay(0, new TypeError('Failed to fetch'))).toBe(1000)
    expect(retryDelay(1, clientError(502))).toBe(2000)
    expect(retryDelay(10, clientError(502))).toBe(30_000)
  })

  it('waits as many seconds as Retry-After asks', () => {
    expect(retryDelay(0, clientError(429, { 'Retry-After': '7' }))).toBe(7000)
    expect(retryDelay(0, clientError(503, { 'Retry-After': '0' }))).toBe(0)
  })

  it('waits until a Retry-After date', () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-08-06T12:00:00Z'))
    const error = clientError(503, { 'Retry-After': 'Thu, 06 Aug 2026 12:00:05 GMT' })
    expect(retryDelay(0, error)).toBe(5000)
    const past = clientError(503, { 'Retry-After': 'Thu, 06 Aug 2026 11:00:00 GMT' })
    expect(retryDelay(0, past)).toBe(0)
  })

  it('never waits longer than 30 seconds', () => {
    expect(retryDelay(0, clientError(429, { 'Retry-After': '3600' }))).toBe(30_000)
  })

  it('falls back to the backoff for an unreadable Retry-After', () => {
    expect(retryDelay(0, clientError(429, { 'Retry-After': 'soon' }))).toBe(1000)
  })

  it('does not read malformed numbers as a date already past', () => {
    // Date.parse reads both as days in 2001.
    expect(retryDelay(0, clientError(429, { 'Retry-After': '1.5' }))).toBe(1000)
    expect(retryDelay(1, clientError(503, { 'Retry-After': '-5' }))).toBe(2000)
  })
})

describe('queryClient', () => {
  it('retries queries through shouldRetry and keeps them fresh for 30 seconds', () => {
    const { queries } = queryClient.getDefaultOptions()
    expect(queries?.retry).toBe(shouldRetry)
    expect(queries?.retryDelay).toBe(retryDelay)
    expect(queries?.staleTime).toBe(30_000)
  })

  it('does not retry mutations, so a create is never sent twice', () => {
    // Left unset, TanStack Query does not retry a mutation at all.
    expect(queryClient.getDefaultOptions().mutations?.retry).toBeUndefined()
  })
})
