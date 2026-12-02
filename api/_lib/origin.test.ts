// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { isSameOriginRequest } from './origin.js'

function request(headers: Record<string, string>, url = 'https://taskflow.example/graphql') {
  return new Request(url, { method: 'POST', headers })
}

describe('isSameOriginRequest', () => {
  it('accepts an Origin matching the Host header', () => {
    const req = request({ origin: 'https://taskflow.example', host: 'taskflow.example' })
    expect(isSameOriginRequest(req)).toBe(true)
  })

  it('compares ports too', () => {
    const req = request({ origin: 'http://localhost:3000', host: 'localhost:5173' })
    expect(isSameOriginRequest(req)).toBe(false)
  })

  it('falls back to the request URL when Host is absent', () => {
    const req = request({ origin: 'https://taskflow.example' })
    expect(isSameOriginRequest(req)).toBe(true)
  })

  it('rejects another site', () => {
    const req = request({ origin: 'https://evil.example', host: 'taskflow.example' })
    expect(isSameOriginRequest(req)).toBe(false)
  })

  it('rejects requests without an Origin header', () => {
    expect(isSameOriginRequest(request({ host: 'taskflow.example' }))).toBe(false)
  })

  it('rejects an opaque "null" origin', () => {
    const req = request({ origin: 'null', host: 'taskflow.example' })
    expect(isSameOriginRequest(req)).toBe(false)
  })

  it('ignores letter case in the Host header', () => {
    const req = request({ origin: 'https://taskflow.example', host: 'TaskFlow.Example' })
    expect(isSameOriginRequest(req)).toBe(true)
  })

  it('treats an explicit default port in Host like the port-less Origin', () => {
    const req = request({ origin: 'https://taskflow.example', host: 'taskflow.example:443' })
    expect(isSameOriginRequest(req)).toBe(true)
  })

  it('still tells a non-default port apart from the default one', () => {
    const req = request({ origin: 'https://taskflow.example', host: 'taskflow.example:8443' })
    expect(isSameOriginRequest(req)).toBe(false)
  })

  it.each(['taskflow.example/graphql', 'user@taskflow.example', 'taskflow.example?x=1'])(
    'rejects a Host header that is not a plain authority (%s)',
    (host) => {
      const req = request({ origin: 'https://taskflow.example', host })
      expect(isSameOriginRequest(req)).toBe(false)
    },
  )

  it.each([
    'taskflow.example#x',
    'taskflow.example\\evil.example',
    'taskflow.example, evil.example',
  ])('rejects a malformed Host header (%s)', (host) => {
    const req = request({ origin: 'https://taskflow.example', host })
    expect(isSameOriginRequest(req)).toBe(false)
  })

  it('rejects an empty Host header instead of falling back to the URL', () => {
    const req = request({ origin: 'https://taskflow.example', host: '' })
    expect(isSameOriginRequest(req)).toBe(false)
  })

  it('does not treat a trailing-dot Host as the same site', () => {
    const req = request({ origin: 'https://taskflow.example', host: 'taskflow.example.' })
    expect(isSameOriginRequest(req)).toBe(false)
  })

  it('matches an IPv6 literal host', () => {
    const req = request(
      { origin: 'http://[::1]:5173', host: '[::1]:5173' },
      'http://[::1]:5173/graphql',
    )
    expect(isSameOriginRequest(req)).toBe(true)
  })

  it('rejects a subdomain of the app host', () => {
    const req = request({ origin: 'https://evil.taskflow.example', host: 'taskflow.example' })
    expect(isSameOriginRequest(req)).toBe(false)
  })

  it('rejects origins with a scheme the app is never served over', () => {
    const req = request({ origin: 'ftp://taskflow.example', host: 'taskflow.example' })
    expect(isSameOriginRequest(req)).toBe(false)
  })
})
