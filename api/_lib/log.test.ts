// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest'
import { logEvent } from './log.js'

afterEach(() => {
  vi.restoreAllMocks()
})

/** Silences `console[method]` and returns a reader for the last line it got. */
function captureConsole(method: 'info' | 'warn' | 'error') {
  const spy = vi.spyOn(console, method).mockImplementation(() => undefined)
  return {
    spy,
    lastLine: (): unknown => JSON.parse(String(spy.mock.lastCall?.[0])),
  }
}

describe('logEvent', () => {
  it('writes one JSON line through the console method for its level', () => {
    const { spy, lastLine } = captureConsole('warn')
    logEvent('warn', 'request_rejected', { reason: 'cross_origin', status: 403 })
    expect(spy).toHaveBeenCalledTimes(1)
    expect(lastLine()).toEqual({
      level: 'warn',
      event: 'request_rejected',
      source: 'graphql-proxy',
      reason: 'cross_origin',
      status: 403,
    })
  })

  it('works without extra fields', () => {
    const { lastLine } = captureConsole('info')
    logEvent('info', 'started')
    expect(lastLine()).toEqual({ level: 'info', event: 'started', source: 'graphql-proxy' })
  })

  it('keeps the name, message and cause of errors', () => {
    const { lastLine } = captureConsole('error')
    const cause = new Error('ECONNRESET')
    logEvent('error', 'upstream_failed', { error: new TypeError('fetch failed', { cause }) })
    expect(lastLine()).toMatchObject({
      error: {
        name: 'TypeError',
        message: 'fetch failed',
        cause: { name: 'Error', message: 'ECONNRESET' },
      },
    })
  })

  it('passes non-Error values through unchanged', () => {
    const { lastLine } = captureConsole('error')
    logEvent('error', 'upstream_failed', { error: 'socket hang up' })
    expect(lastLine()).toMatchObject({ error: 'socket hang up' })
  })
})
