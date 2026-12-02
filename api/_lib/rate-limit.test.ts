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
    expect(limiter.consume('a')).toEqual({
      allowed: false,
      retryAfterSeconds: 45,
      firstRefusal: true,
    })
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
    expect(limiter.consume('a')).toEqual({
      allowed: false,
      retryAfterSeconds: 1,
      firstRefusal: false,
    })
  })

  it('marks only the first refusal of each window', () => {
    const { limiter, advance } = limiterAt(0, { limit: 1 })
    limiter.consume('a')
    expect(limiter.consume('a').firstRefusal).toBe(true)
    expect(limiter.consume('a').firstRefusal).toBe(false)
    advance(60_000)
    limiter.consume('a')
    expect(limiter.consume('a').firstRefusal).toBe(true)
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

  it('leaves an IPv4 address as it is', () => {
    expect(clientIp(request({ 'x-forwarded-for': '203.0.113.7' }))).toBe('203.0.113.7')
  })

  it('keys an IPv6 address by its /64 network', () => {
    expect(clientIp(request({ 'x-forwarded-for': '2001:db8:1:2:3:4:5:6' }))).toBe(
      '2001:db8:1:2::/64',
    )
  })

  it('gives every address in one /64 the same key, however it is written', () => {
    const keys = ['2001:db8:a:b::1', '2001:0DB8:000a:000b:ffff::', '[2001:db8:a:b:1:2:3:4]'].map(
      (address) => clientIp(request({ 'x-forwarded-for': address })),
    )
    expect(new Set(keys)).toEqual(new Set(['2001:db8:a:b::/64']))
  })

  it('keeps neighbouring /64 networks apart', () => {
    const a = clientIp(request({ 'x-forwarded-for': '2001:db8:a:b::1' }))
    const b = clientIp(request({ 'x-forwarded-for': '2001:db8:a:c::1' }))
    expect(a).not.toBe(b)
  })

  it('expands a leading :: before taking the network', () => {
    expect(clientIp(request({ 'x-real-ip': '::1' }))).toBe('0:0:0:0::/64')
  })

  it('drops a zone index', () => {
    expect(clientIp(request({ 'x-real-ip': 'fe80::1%eth0' }))).toBe('fe80:0:0:0::/64')
  })

  it('keys an IPv4-mapped IPv6 address by its IPv4 address', () => {
    expect(clientIp(request({ 'x-forwarded-for': '::ffff:203.0.113.7' }))).toBe('203.0.113.7')
  })

  it('keys an IPv4-mapped address written in hex by its IPv4 address', () => {
    expect(clientIp(request({ 'x-forwarded-for': '::ffff:cb00:7107' }))).toBe('203.0.113.7')
    expect(clientIp(request({ 'x-forwarded-for': '0:0:0:0:0:FFFF:C633:6401' }))).toBe(
      '198.51.100.1',
    )
  })

  it('keys the long dotted spelling of an IPv4-mapped address by its IPv4 address', () => {
    expect(clientIp(request({ 'x-forwarded-for': '0:0:0:0:0:ffff:203.0.113.7' }))).toBe(
      '203.0.113.7',
    )
  })

  it('drops the port from an IPv4 address', () => {
    expect(clientIp(request({ 'x-forwarded-for': '203.0.113.7:51234' }))).toBe('203.0.113.7')
  })

  it('drops the port from a bracketed IPv6 address', () => {
    expect(clientIp(request({ 'x-forwarded-for': '[2001:db8:a:b::1]:443' }))).toBe(
      '2001:db8:a:b::/64',
    )
  })

  it('uses an embedded IPv4 with an octet over 255 as it is', () => {
    expect(clientIp(request({ 'x-forwarded-for': '::ffff:256.0.0.1' }))).toBe('::ffff:256.0.0.1')
  })

  it.each(['1::2::3', '1:2:3:4:5:6:7', '12345::1', 'not-an-ip'])(
    'uses a value that is not valid IPv6 as it is (%s)',
    (value) => {
      expect(clientIp(request({ 'x-forwarded-for': value }))).toBe(value)
    },
  )

  it('groups requests without any address under one key', () => {
    expect(clientIp(request({}))).toBe('unknown')
  })
})
