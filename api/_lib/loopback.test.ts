// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { isLocalhost } from './loopback.js'

describe('isLocalhost', () => {
  it.each(['http://localhost:4000', 'http://127.0.0.1:4000', 'http://[::1]:4000'])(
    'accepts the loopback host of %s',
    (url) => {
      expect(isLocalhost(new URL(url).hostname)).toBe(true)
    },
  )

  it.each(['http://api.example', 'http://localhost.evil.example', 'http://10.0.0.1'])(
    'rejects the host of %s',
    (url) => {
      expect(isLocalhost(new URL(url).hostname)).toBe(false)
    },
  )
})
