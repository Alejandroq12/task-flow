// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { apiUrlProblem, isLocalhost } from './loopback.js'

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

describe('apiUrlProblem', () => {
  const strict = { allowInsecureLocalhost: false }
  const local = { allowInsecureLocalhost: true }

  it('accepts an https URL', () => {
    expect(apiUrlProblem('https://api.example/graphql', strict)).toBeNull()
  })

  it.each(['', 'not a url', '/graphql', 'api.example/graphql'])('calls %j invalid', (apiUrl) => {
    expect(apiUrlProblem(apiUrl, local)).toBe('invalid')
  })

  it('ignores the letter case of the scheme and host', () => {
    expect(apiUrlProblem('HTTPS://API.example/graphql', strict)).toBeNull()
    expect(apiUrlProblem('HTTP://LocalHost:4000/graphql', local)).toBeNull()
  })

  it('calls plaintext http insecure, even on localhost, unless allowed', () => {
    expect(apiUrlProblem('http://api.example/graphql', strict)).toBe('insecure')
    expect(apiUrlProblem('http://localhost:4000/graphql', strict)).toBe('insecure')
  })

  it('allows plaintext http on a loopback host when opted in', () => {
    expect(apiUrlProblem('http://localhost:4000/graphql', local)).toBeNull()
    expect(apiUrlProblem('http://[::1]:4000/graphql', local)).toBeNull()
    expect(apiUrlProblem('http://api.example/graphql', local)).toBe('insecure')
  })

  it.each(['ws://localhost:4000/graphql', 'ftp://localhost/graphql', 'file:///graphql'])(
    'calls the non-http scheme of %s insecure',
    (apiUrl) => {
      expect(apiUrlProblem(apiUrl, local)).toBe('insecure')
    },
  )
})
