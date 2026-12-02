// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { clientIp, createFixedWindowLimiter } from './rate-limit.js'

function limiterAt(start = 0, options: { limit?: number; maxKeys?: number } = {}) {
  let time = start
  const limiter = createFixedWindowLimiter({
    limit: options.limit ?? 2,
    windowMs: 60_000,
    maxKeys: options.maxKeys,
    now: () => time,
  })
  return {
    limiter,
    advance: (ms: number) => {
      time += ms
    },
  }
}

describe('createFixedWindowLimiter', () => {
  it('allows hits up to the limit, then refuses with the time left', () => {
    const { limiter, advance } = limiterAt()
    expect(limiter.consume('a')).toEqual({ allowed: true, retryAfterSeconds: 0 })
    expect(limiter.consume('a').allowed).toBe(true)
    advance(15_500)
    expect(limiter.consume('a')).toEqual({ allowed: false, retryAfterSeconds: 45 })
  })

  it('counts each key separately', () => {
    const { limiter } = limiterAt()
    limiter.consume('a')
    limiter.consume('a')
    expect(limiter.consume('a').allowed).toBe(false)
    expect(limiter.consume('b').allowed).toBe(true)
  })

  it('starts a fresh window once the old one ends', () => {
    const { limiter, advance } = limiterAt()
    limiter.consume('a')
    limiter.consume('a')
    expect(limiter.consume('a').allowed).toBe(false)
    advance(60_000)
    expect(limiter.consume('a')).toEqual({ allowed: true, retryAfterSeconds: 0 })
  })

  it('keeps refusing for the rest of the window', () => {
    const { limiter, advance } = limiterAt(0, { limit: 1 })
    limiter.consume('a')
    expect(limiter.consume('a').allowed).toBe(false)
    advance(59_999)
    expect(limiter.consume('a')).toEqual({ allowed: false, retryAfterSeconds: 1 })
  })

  it('drops the oldest key when it tracks too many', () => {
    const { limiter } = limiterAt(0, { limit: 1, maxKeys: 2 })
    limiter.consume('a')
    limiter.consume('b')
    // Tracking "c" evicts "a", so "a" starts over with a fresh window.
    limiter.consume('c')
    expect(limiter.consume('a').allowed).toBe(true)
    expect(limiter.consume('c').allowed).toBe(false)
  })

  it('evicts expired windows before live ones', () => {
    const { limiter, advance } = limiterAt(0, { limit: 1, maxKeys: 2 })
    limiter.consume('a')
    advance(30_000)
    limiter.consume('b')
    advance(30_000)
    // "a" has expired; making room for "c" must not cost "b" its count.
    limiter.consume('c')
    expect(limiter.consume('b').allowed).toBe(false)
  })

  it('clears every expired window before dropping a live one', () => {
    const { limiter, advance } = limiterAt(0, { limit: 1, maxKeys: 3 })
    limiter.consume('a')
    advance(10_000)
    limiter.consume('b')
    advance(60_000)
    limiter.consume('c')
    // The table is full, but "a" and "b" have both expired: "c" keeps its count.
    limiter.consume('d')
    expect(limiter.consume('c').allowed).toBe(false)
    expect(limiter.consume('d').allowed).toBe(false)
  })

  it('treats a key whose window was renewed as the newest', () => {
    const { limiter, advance } = limiterAt(0, { limit: 1, maxKeys: 2 })
    limiter.consume('a')
    advance(30_000)
    limiter.consume('b')
    advance(30_000)
    // "a" starts a new window and moves behind "b" in the eviction order.
    limiter.consume('a')
    advance(30_000)
    // "b" has expired by now and goes first; the renewed "a" is kept.
    limiter.consume('c')
    expect(limiter.consume('a').allowed).toBe(false)
  })
})

describe('clientIp', () => {
  function request(headers: Record<string, string>) {
    return new Request('https://taskflow.example/graphql', { headers })
  }

  it('takes the first address in x-forwarded-for', () => {
    expect(clientIp(request({ 'x-forwarded-for': '203.0.113.7, 10.0.0.1' }))).toBe('203.0.113.7')
  })

  it('falls back to x-real-ip', () => {
    expect(clientIp(request({ 'x-real-ip': '203.0.113.8' }))).toBe('203.0.113.8')
  })

  it('ignores an empty x-forwarded-for', () => {
    expect(clientIp(request({ 'x-forwarded-for': ' ', 'x-real-ip': '203.0.113.9' }))).toBe(
      '203.0.113.9',
    )
  })

  it('groups requests without any address under one key', () => {
    expect(clientIp(request({}))).toBe('unknown')
  })
})
