// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest'
import { logEvent } from './log.js'

afterEach(() => {
  vi.restoreAllMocks()
})

/** Silences `console[method]` and returns a reader for the last line it got. */
function captureConsole(method: 'warn' | 'error') {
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
    const { lastLine } = captureConsole('error')
    logEvent('error', 'started')
    expect(lastLine()).toEqual({ level: 'error', event: 'started', source: 'graphql-proxy' })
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

  it('keeps the code Node attaches to network errors', () => {
    const { lastLine } = captureConsole('error')
    const cause = Object.assign(new Error('connect ECONNREFUSED 127.0.0.1:443'), {
      code: 'ECONNREFUSED',
    })
    logEvent('error', 'upstream_failed', { error: new TypeError('fetch failed', { cause }) })
    expect(lastLine()).toMatchObject({
      error: { name: 'TypeError', cause: { code: 'ECONNREFUSED' } },
    })
  })

  it('leaves out a code that is not a string', () => {
    const { lastLine } = captureConsole('error')
    logEvent('error', 'upstream_failed', { error: Object.assign(new Error('x'), { code: 42 }) })
    expect(lastLine()).toEqual({
      level: 'error',
      event: 'upstream_failed',
      source: 'graphql-proxy',
      error: { name: 'Error', message: 'x' },
    })
  })

  it('stops following a cyclic cause chain', () => {
    const { spy, lastLine } = captureConsole('error')
    const first = new Error('first')
    const second = new Error('second', { cause: first })
    first.cause = second
    logEvent('error', 'upstream_failed', { error: first })
    expect(spy).toHaveBeenCalledTimes(1)
    expect(lastLine()).toMatchObject({
      error: { message: 'first', cause: { message: 'second', cause: { message: 'first' } } },
    })
  })

  it('keeps the inner errors of an AggregateError', () => {
    const { lastLine } = captureConsole('error')
    const attempts = [
      Object.assign(new Error('connect ECONNREFUSED ::1:443'), { code: 'ECONNREFUSED' }),
      Object.assign(new Error('connect ETIMEDOUT 192.0.2.1:443'), { code: 'ETIMEDOUT' }),
    ]
    const cause = Object.assign(new AggregateError(attempts, ''), { code: 'ETIMEDOUT' })
    logEvent('error', 'upstream_failed', { error: new TypeError('fetch failed', { cause }) })
    expect(lastLine()).toMatchObject({
      error: {
        cause: {
          name: 'AggregateError',
          code: 'ETIMEDOUT',
          errors: [
            { message: 'connect ECONNREFUSED ::1:443', code: 'ECONNREFUSED' },
            { message: 'connect ETIMEDOUT 192.0.2.1:443', code: 'ETIMEDOUT' },
          ],
        },
      },
    })
  })

  it('logs only the first few inner errors of a large AggregateError', () => {
    const { lastLine } = captureConsole('error')
    const attempts = Array.from({ length: 20 }, (_, index) => new Error(`attempt ${String(index)}`))
    logEvent('error', 'upstream_failed', { error: new AggregateError(attempts, 'all failed') })
    const line = lastLine() as { error: { errors: unknown[] } }
    expect(line.error.errors).toHaveLength(5)
    expect(line.error.errors[0]).toEqual({ name: 'Error', message: 'attempt 0' })
  })

  it('passes non-Error values through unchanged', () => {
    const { lastLine } = captureConsole('error')
    logEvent('error', 'upstream_failed', { error: 'socket hang up' })
    expect(lastLine()).toMatchObject({ error: 'socket hang up' })
  })

  it('still logs the event when a field cannot be serialized', () => {
    const { lastLine } = captureConsole('error')
    const cyclic: Record<string, unknown> = {}
    cyclic.self = cyclic
    expect(() => {
      logEvent('error', 'upstream_failed', { error: new Error('x', { cause: cyclic }) })
    }).not.toThrow()
    expect(lastLine()).toEqual({
      level: 'error',
      event: 'upstream_failed',
      source: 'graphql-proxy',
      unserializableFields: true,
    })
  })

  it('does not throw on a BigInt field', () => {
    const { lastLine } = captureConsole('warn')
    logEvent('warn', 'request_rejected', { size: 1n })
    expect(lastLine()).toMatchObject({ event: 'request_rejected', unserializableFields: true })
  })
})
