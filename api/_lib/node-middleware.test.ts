// @vitest-environment node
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
  let resolveEnd: (body: string) => void = () => undefined
  const ended = new Promise<string>((resolve) => {
    resolveEnd = resolve
  })
  const res = {
    statusCode: 200,
    setHeader: (name: string, value: string) => headers.set(name, value),
    end: (body: string) => {
      resolveEnd(body)
    },
  }
  return { res: res as unknown as ServerResponse, raw: res, headers, ended }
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
