// @vitest-environment node
import { EventEmitter } from 'node:events'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { Readable } from 'node:stream'
import { describe, expect, it, vi } from 'vitest'
import { toNodeMiddleware } from './node-middleware.js'

function fakeRequest(method: string, body: string[], headers: Record<string, string>) {
  return Object.assign(Readable.from(body.map((chunk) => Buffer.from(chunk))), {
    method,
    url: '/',
    headers,
  }) as unknown as IncomingMessage
}

function fakeResponse() {
  const headers = new Map<string, string>()
  const events = new EventEmitter()
  let resolveEnd: (body: string) => void = () => undefined
  const ended = new Promise<string>((resolve) => {
    resolveEnd = resolve
  })
  const res = {
    statusCode: 200,
    writableEnded: false,
    setHeader: (name: string, value: string) => headers.set(name, value),
    on: (event: string, listener: () => void) => events.on(event, listener),
    end: (body: string) => {
      res.writableEnded = true
      resolveEnd(body)
    },
  }
  /** Simulates the connection closing, as Node does after or instead of end(). */
  const close = () => events.emit('close')
  return { res: res as unknown as ServerResponse, raw: res, headers, ended, close }
}

describe('toNodeMiddleware', () => {
  it('passes method, headers and the full body to the handler', async () => {
    const handler = vi.fn((request: Request) =>
      Promise.resolve(new Response(request.body, { status: 201, headers: { 'x-test': '1' } })),
    )
    const req = fakeRequest('POST', ['{"query":', '"{ a }"}'], {
      host: 'localhost:5173',
      origin: 'http://localhost:5173',
    })
    const { res, raw, headers, ended } = fakeResponse()

    toNodeMiddleware(handler)(req, res, () => undefined)

    expect(await ended).toBe('{"query":"{ a }"}')
    expect(raw.statusCode).toBe(201)
    expect(headers.get('x-test')).toBe('1')
    const request = handler.mock.calls[0]?.[0]
    expect(request?.method).toBe('POST')
    expect(request?.headers.get('origin')).toBe('http://localhost:5173')
    expect(request ? new URL(request.url).host : undefined).toBe('localhost:5173')
  })

  it('drops HTTP/2 pseudo-headers and takes the host from :authority', async () => {
    const handler = vi.fn<(request: Request) => Promise<Response>>(() =>
      Promise.resolve(new Response('ok')),
    )
    const req = fakeRequest('POST', ['{}'], {
      ':method': 'POST',
      ':authority': 'localhost:5173',
      origin: 'https://localhost:5173',
    })
    const { res, ended } = fakeResponse()

    toNodeMiddleware(handler)(req, res, () => undefined)

    expect(await ended).toBe('ok')
    const request = handler.mock.calls[0]?.[0]
    expect(request?.headers.get('origin')).toBe('https://localhost:5173')
    expect(request ? new URL(request.url).host : undefined).toBe('localhost:5173')
  })

  it('aborts the request signal when the client disconnects early', async () => {
    let seen: Request | undefined
    const handler = (request: Request) => {
      seen = request
      return new Promise<Response>(() => undefined)
    }
    const { res, close } = fakeResponse()

    const req = fakeRequest('POST', ['{}'], { host: 'localhost' })
    toNodeMiddleware(handler)(req, res, () => undefined)
    await vi.waitFor(() => {
      expect(seen).toBeDefined()
    })
    close()

    expect(seen?.signal.aborted).toBe(true)
  })

  it('leaves the signal alone when the connection closes after the response', async () => {
    let seen: Request | undefined
    const handler = (request: Request) => {
      seen = request
      return Promise.resolve(new Response('ok'))
    }
    const { res, ended, close } = fakeResponse()

    const req = fakeRequest('POST', ['{}'], { host: 'localhost' })
    toNodeMiddleware(handler)(req, res, () => undefined)
    await ended
    close()

    expect(seen?.signal.aborted).toBe(false)
  })

  it('drains, rather than destroys, an upload the handler stops reading', async () => {
    const handler = async (request: Request) => {
      const reader = request.body?.getReader()
      await reader?.read()
      // What the size cap does once an upload passes it.
      await reader?.cancel()
      return new Response('too large', { status: 413 })
    }
    const req = fakeRequest('POST', ['a', 'b', 'c', 'd'], { host: 'localhost' })
    const onEnd = vi.fn()
    req.on('end', onEnd)
    const { res, raw, ended } = fakeResponse()

    toNodeMiddleware(handler)(req, res, () => undefined)

    expect(await ended).toBe('too large')
    expect(raw.statusCode).toBe(413)
    await vi.waitFor(() => {
      expect(onEnd).toHaveBeenCalled()
    })
  })

  it('drains an upload the handler refused without reading', async () => {
    const handler = () => Promise.resolve(new Response('forbidden', { status: 403 }))
    const req = fakeRequest('POST', ['a', 'b', 'c', 'd'], { host: 'localhost' })
    const onEnd = vi.fn()
    req.on('end', onEnd)
    const { res, ended } = fakeResponse()

    toNodeMiddleware(handler)(req, res, () => undefined)

    expect(await ended).toBe('forbidden')
    await vi.waitFor(() => {
      expect(onEnd).toHaveBeenCalled()
    })
  })

  it('reports an upload that fails midway as a body read error', async () => {
    const req = Object.assign(
      new Readable({
        read() {
          this.destroy(new Error('ECONNRESET'))
        },
      }),
      { method: 'POST', url: '/', headers: { host: 'localhost' } },
    ) as unknown as IncomingMessage
    const handler = async (request: Request) => {
      await expect(request.text()).rejects.toThrow()
      return new Response('unreadable', { status: 400 })
    }
    const { res, ended } = fakeResponse()

    toNodeMiddleware(handler)(req, res, () => undefined)

    expect(await ended).toBe('unreadable')
  })

  it('hands handler failures to next()', async () => {
    const failure = new Error('boom')
    const next = vi.fn()
    const { res } = fakeResponse()

    toNodeMiddleware(() => Promise.reject(failure))(fakeRequest('GET', [], {}), res, next)

    await vi.waitFor(() => {
      expect(next).toHaveBeenCalledWith(failure)
    })
  })
})
