// @vitest-environment node
import { EventEmitter } from 'node:events'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { graphqlProxy, graphqlProxyMiddleware } from './vite-plugin.js'

const config = { apiUrl: 'https://api.example/graphql', apiToken: 'secret-token' }

/** A bodiless request as Connect hands it over: the mount already stripped. */
function fakeRequest(url: string) {
  return { method: 'GET', url, headers: { host: 'localhost:5173' } } as unknown as IncomingMessage
}

function fakeResponse() {
  const events = new EventEmitter()
  let resolveEnd: (status: number) => void = () => undefined
  const ended = new Promise<number>((resolve) => {
    resolveEnd = resolve
  })
  const res = {
    statusCode: 200,
    writableEnded: false,
    setHeader: () => undefined,
    on: (event: string, listener: () => void) => events.on(event, listener),
    end: () => {
      res.writableEnded = true
      resolveEnd(res.statusCode)
    },
  }
  return { res: res as unknown as ServerResponse, raw: res, ended }
}

beforeEach(() => {
  // The proxy logs the 405 it answers; keep the test output clean.
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('graphqlProxyMiddleware', () => {
  it.each(['/', '', '/?debug=1'])('hands the exact mount path (%j) to the proxy', async (url) => {
    const next = vi.fn()
    const { res, ended } = fakeResponse()

    graphqlProxyMiddleware(config)(fakeRequest(url), res, next)

    // GET reaches the proxy's own method check, so the proxy answered.
    expect(await ended).toBe(405)
    expect(next).not.toHaveBeenCalled()
  })

  it.each(['/anything', '/nested/path?x=1', '//'])('lets %s fall through to Vite', (url) => {
    const next = vi.fn()
    const { res, raw } = fakeResponse()

    graphqlProxyMiddleware(config)(fakeRequest(url), res, next)

    expect(next).toHaveBeenCalledWith()
    expect(raw.writableEnded).toBe(false)
  })
})

describe('graphqlProxy', () => {
  it('mounts the proxy at /graphql on the dev and preview servers', () => {
    // Only the hooks' function form is used; narrow the Plugin type to it.
    const plugin = graphqlProxy(config) as unknown as {
      configureServer: (server: unknown) => void
      configurePreviewServer: (server: unknown) => void
    }
    const devUse = vi.fn()
    const previewUse = vi.fn()

    plugin.configureServer({ middlewares: { use: devUse } })
    plugin.configurePreviewServer({ middlewares: { use: previewUse } })

    expect(devUse).toHaveBeenCalledWith('/graphql', expect.any(Function))
    expect(previewUse).toHaveBeenCalledWith('/graphql', expect.any(Function))
  })
})
