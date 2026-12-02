export interface RateLimitResult {
  allowed: boolean
  /** Whole seconds until the caller's window resets; 0 while allowed. */
  retryAfterSeconds: number
}

export interface RateLimiter {
  /** Counts one hit for `key` and says whether it is within the limit. */
  consume(key: string): RateLimitResult
}

export interface FixedWindowOptions {
  /** Hits allowed per key in each window. */
  limit: number
  windowMs: number
  /** Keys tracked at once; the oldest is dropped past this, bounding memory. */
  maxKeys?: number
  /** Clock, injectable for tests. */
  now?: () => number
}

interface Window {
  count: number
  resetAt: number
}

/**
 * A fixed-window counter kept in memory.
 *
 * On serverless this is deliberately best-effort: each warm function instance
 * has its own counters and a cold start resets them, so the effective limit
 * is "per key, per instance". That still blunts a single client hammering the
 * endpoint (which a warm instance serves), without needing a shared store.
 */
export function createFixedWindowLimiter({
  limit,
  windowMs,
  maxKeys = 10_000,
  now = Date.now,
}: FixedWindowOptions): RateLimiter {
  const windows = new Map<string, Window>()

  function evict(at: number): void {
    // Every window gets resetAt = now + windowMs when it is (re)inserted, so
    // Map order is expiry order: the expired ones form a prefix. Stop at the
    // first live window instead of scanning every tracked key on each miss.
    for (const [key, window] of windows) {
      if (window.resetAt > at) break
      windows.delete(key)
    }
    // Still full of live windows: drop the oldest (Map keeps insertion order).
    while (windows.size >= maxKeys) {
      const oldest = windows.keys().next()
      if (oldest.done) break
      windows.delete(oldest.value)
    }
  }

  return {
    consume(key) {
      const at = now()
      const current = windows.get(key)
      if (current === undefined || current.resetAt <= at) {
        // Re-insert so an expired key moves to the end of the eviction order.
        windows.delete(key)
        if (windows.size >= maxKeys) evict(at)
        windows.set(key, { count: 1, resetAt: at + windowMs })
        return { allowed: true, retryAfterSeconds: 0 }
      }
      current.count += 1
      if (current.count <= limit) return { allowed: true, retryAfterSeconds: 0 }
      return { allowed: false, retryAfterSeconds: Math.ceil((current.resetAt - at) / 1000) }
    },
  }
}

/**
 * Collapses an IPv6 address to its /64 network, the block a single
 * subscriber is usually handed: counting each /128 separately would let one
 * client rotate through 2^64 addresses and never hit the limit. IPv4-mapped
 * addresses (`::ffff:203.0.113.7`) count as their IPv4 address. Anything that
 * does not parse as IPv6 is returned unchanged.
 */
function rateLimitKey(address: string): string {
  const ip = address.replace(/^\[|\]$/g, '').replace(/%.*$/, '').toLowerCase()
  const mapped = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/.exec(ip)
  if (mapped?.[1]) return mapped[1]
  if (!/^[0-9a-f:]+$/.test(ip) || !ip.includes(':')) return address
  const halves = ip.split('::')
  if (halves.length > 2) return address
  const [head = '', tail] = halves
  const headGroups = head ? head.split(':') : []
  const tailGroups = tail ? tail.split(':') : []
  // `::` stands for one or more zero groups; without it there must be eight.
  const zeros = 8 - headGroups.length - tailGroups.length
  if (tail === undefined ? zeros !== 0 : zeros < 1) return address
  const groups = [...headGroups, ...Array<string>(zeros).fill('0'), ...tailGroups]
  if (groups.some((group) => group.length === 0 || group.length > 4)) return address
  const values = groups.map((group) => parseInt(group, 16))
  // An IPv4-mapped address spelled in hex (`::ffff:cb00:7107`) has an all-zero
  // /64, which would put every IPv4 client in one bucket: key it by its IPv4.
  const [, , , , , marker = 0, high = 0, low = 0] = values
  if (values.slice(0, 5).every((value) => value === 0) && marker === 0xffff) {
    return [high >> 8, high & 0xff, low >> 8, low & 0xff].join('.')
  }
  const network = values.slice(0, 4).map((value) => value.toString(16))
  return `${network.join(':')}::/64`
}

/**
 * Best guess at the caller's network, for rate-limit keys only — never for
 * authorization. Vercel overwrites `x-forwarded-for` with the real client
 * address, so it cannot be spoofed there; elsewhere (the dev server) it is
 * whatever the client sent, which is fine for a local limit.
 */
export function clientIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
  const address = forwarded || request.headers.get('x-real-ip')?.trim()
  return address ? rateLimitKey(address) : 'unknown'
}
