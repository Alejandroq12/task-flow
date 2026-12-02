// @vitest-environment node
import { print } from 'graphql'
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest'
import { DeleteTaskDocument, UsersDocument } from '../../src/graphql/generated/graphql.js'
import { proxyGraphqlRequest, type GraphqlProxyConfig } from './proxy.js'
import { createFixedWindowLimiter, type RateLimiter } from './rate-limit.js'

const config: GraphqlProxyConfig = {
  apiUrl: 'https://api.example/graphql',
  apiToken: 'secret-token',
}
const usersQuery = print(UsersDocument)

let warnSpy: MockInstance<typeof console.warn>
let errorSpy: MockInstance<typeof console.error>

/** Every structured log line the proxy wrote, parsed. */
function loggedEvents(): Record<string, unknown>[] {
  const calls = [...warnSpy.mock.calls, ...errorSpy.mock.calls]
  return calls.map((args) => JSON.parse(String(args[0])) as Record<string, unknown>)
}

function appRequest(
  body: unknown = { query: usersQuery },
  {
    headers = {},
    method = 'POST',
    signal,
  }: { headers?: Record<string, string>; method?: string; signal?: AbortSignal } = {},
) {
  return new Request('https://taskflow.example/graphql', {
    method,
    signal,
    headers: {
      origin: 'https://taskflow.example',
      host: 'taskflow.example',
      'content-type': 'application/json',
      ...headers,
    },
    body: method === 'GET' ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  })
}

async function errorMessage(response: Response): Promise<string | undefined> {
  const json = (await response.json()) as { errors?: { message: string }[] }
  return json.errors?.[0]?.message
}

const fetchMock = vi.fn<typeof fetch>()

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
  // Rejections and upstream failures are logged on purpose; keep the test output clean.
  warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined)
  // A fresh reply per call: a Response body can only be read once, so a test
  // that reaches upstream twice would otherwise get a used-up body back.
  fetchMock.mockImplementation(() => Promise.resolve(Response.json({ data: { users: [] } })))
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  fetchMock.mockReset()
})

describe('proxyGraphqlRequest', () => {
  it('forwards an allowed operation with the Bearer token', async () => {
    const response = await proxyGraphqlRequest(
      appRequest({ query: usersQuery, extensions: { x: 1 } }),
      config,
    )

    expect(response.status).toBe(200)
    expect(response.headers.get('cache-control')).toBe('no-store')
    expect(await response.json()).toEqual({ data: { users: [] } })
    const [url, init] = fetchMock.mock.lastCall ?? [undefined, undefined]
    expect(url).toBe(config.apiUrl)
    expect(new Headers(init?.headers).get('authorization')).toBe('Bearer secret-token')
    // Re-serialized from the validated fields: `extensions` is dropped.
    const forwarded = init?.body
    expect(typeof forwarded).toBe('string')
    expect(JSON.parse(forwarded as string) as unknown).toEqual({
      query: usersQuery,
      operationName: 'Users',
    })
  })

  it('asks the upstream for plain JSON', async () => {
    await proxyGraphqlRequest(appRequest(), config)
    const init = fetchMock.mock.lastCall?.[1]
    expect(new Headers(init?.headers).get('accept')).toBe('application/json')
  })

  it('forwards the allowlisted document and name, not what the caller sent', async () => {
    const compact = usersQuery.replace(/\s+/g, ' ')
    await proxyGraphqlRequest(
      appRequest({ query: `# sent by hand\n${compact}`, operationName: 'Other' }),
      config,
    )
    const forwarded = fetchMock.mock.lastCall?.[1]?.body
    expect(JSON.parse(forwarded as string) as unknown).toEqual({
      query: usersQuery,
      operationName: 'Users',
    })
  })

  it('relays upstream GraphQL errors with their status', async () => {
    fetchMock.mockResolvedValue(Response.json({ errors: [{ message: 'boom' }] }, { status: 400 }))
    const response = await proxyGraphqlRequest(appRequest(), config)
    expect(response.status).toBe(400)
    expect(await errorMessage(response)).toBe('boom')
  })

  it.each([
    ['a missing token', { ...config, apiToken: undefined }],
    ['an empty token', { ...config, apiToken: '' }],
    ['a malformed URL', { ...config, apiUrl: 'not a url' }],
    ['a plaintext URL', { ...config, apiUrl: 'http://api.example/graphql' }],
  ])('refuses to run with %s', async (_label, badConfig) => {
    const response = await proxyGraphqlRequest(appRequest(), badConfig)
    expect(response.status).toBe(500)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('allows a plaintext localhost upstream only when opted in', async () => {
    const local = { ...config, apiUrl: 'http://localhost:4000/graphql' }
    expect((await proxyGraphqlRequest(appRequest(), local)).status).toBe(500)
    const optedIn = { ...local, allowInsecureLocalhost: true }
    expect((await proxyGraphqlRequest(appRequest(), optedIn)).status).toBe(200)
  })

  it('rejects methods other than POST', async () => {
    const response = await proxyGraphqlRequest(appRequest(undefined, { method: 'GET' }), config)
    expect(response.status).toBe(405)
    expect(response.headers.get('allow')).toBe('POST')
  })

  it('logs which method was refused', async () => {
    await proxyGraphqlRequest(appRequest(undefined, { method: 'GET' }), config)
    expect(loggedEvents()[0]).toMatchObject({ reason: 'method_not_allowed', method: 'GET' })
  })

  it('rejects cross-origin callers', async () => {
    const request = appRequest(undefined, { headers: { origin: 'https://evil.example' } })
    expect((await proxyGraphqlRequest(request, config)).status).toBe(403)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('rejects non-JSON bodies', async () => {
    const request = appRequest('query=1', { headers: { 'content-type': 'text/plain' } })
    expect((await proxyGraphqlRequest(request, config)).status).toBe(415)
  })

  it('accepts a JSON content type with parameters', async () => {
    const request = appRequest(undefined, {
      headers: { 'content-type': 'Application/JSON; charset=utf-8' },
    })
    expect((await proxyGraphqlRequest(request, config)).status).toBe(200)
  })

  it('rejects media types that merely start with application/json', async () => {
    const request = appRequest(undefined, { headers: { 'content-type': 'application/json-seq' } })
    expect((await proxyGraphqlRequest(request, config)).status).toBe(415)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('rejects oversized bodies', async () => {
    const request = appRequest({ query: usersQuery, variables: { pad: 'x'.repeat(20_000) } })
    expect((await proxyGraphqlRequest(request, config)).status).toBe(413)
  })

  it('refuses a declared Content-Length over the cap without reading the body', async () => {
    const request = appRequest(undefined, { headers: { 'content-length': '999999' } })
    const response = await proxyGraphqlRequest(request, config)
    expect(response.status).toBe(413)
    expect(request.bodyUsed).toBe(false)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('never grants a CORS preflight', async () => {
    const response = await proxyGraphqlRequest(appRequest(undefined, { method: 'OPTIONS' }), config)
    expect(response.status).toBe(405)
    expect(response.headers.get('access-control-allow-origin')).toBeNull()
  })

  it('marks refusals as uncacheable', async () => {
    const request = appRequest(undefined, { headers: { origin: 'https://evil.example' } })
    const response = await proxyGraphqlRequest(request, config)
    expect(response.headers.get('cache-control')).toBe('no-store')
    expect(response.headers.get('content-type')).toMatch(/^application\/json/)
  })

  it('answers 400 when the upload breaks off midway', async () => {
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode('{"query":'))
        controller.error(new Error('connection reset'))
      },
    })
    const request = new Request('https://taskflow.example/graphql', {
      method: 'POST',
      headers: {
        origin: 'https://taskflow.example',
        host: 'taskflow.example',
        'content-type': 'application/json',
      },
      body,
      duplex: 'half',
    })
    const response = await proxyGraphqlRequest(request, config)
    expect(response.status).toBe(400)
    expect(await errorMessage(response)).toMatch(/could not read/i)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('does not log an upload the browser itself abandoned', async () => {
    const controller = new AbortController()
    const body = new ReadableStream<Uint8Array>({
      start(stream) {
        stream.enqueue(new TextEncoder().encode('{"query":'))
        controller.abort()
        stream.error(new Error('aborted'))
      },
    })
    const request = new Request('https://taskflow.example/graphql', {
      method: 'POST',
      headers: {
        origin: 'https://taskflow.example',
        host: 'taskflow.example',
        'content-type': 'application/json',
      },
      body,
      duplex: 'half',
      signal: controller.signal,
    })
    const response = await proxyGraphqlRequest(request, config)
    expect(response.status).toBe(499)
    expect(loggedEvents()).toEqual([])
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('answers 400 for a body that is not valid UTF-8', async () => {
    // 0xc3 0x28 is a truncated two-byte sequence, then `"}`.
    const prefix = new TextEncoder().encode('{"query":"')
    const bytes = new Uint8Array([...prefix, 0xc3, 0x28, 0x22, 0x7d])
    const request = new Request('https://taskflow.example/graphql', {
      method: 'POST',
      headers: {
        origin: 'https://taskflow.example',
        host: 'taskflow.example',
        'content-type': 'application/json',
      },
      body: bytes,
    })
    const response = await proxyGraphqlRequest(request, config)
    expect(response.status).toBe(400)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('rejects malformed bodies', async () => {
    expect((await proxyGraphqlRequest(appRequest('{'), config)).status).toBe(400)
  })

  it('rejects operations the app does not send', async () => {
    const request = appRequest({ query: '{ __schema { types { name } } }' })
    expect((await proxyGraphqlRequest(request, config)).status).toBe(403)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('tells a user on an outdated tab to reload', async () => {
    const response = await proxyGraphqlRequest(appRequest({ query: '{ users { email } }' }), config)
    expect(await errorMessage(response)).toMatch(/reload the page/i)
  })

  it('logs the operation name a refused document claimed', async () => {
    // Asks for a field the app's own Users query does not.
    const request = appRequest({
      query: 'query Users { users { id email } }',
      operationName: 'Users',
    })
    await proxyGraphqlRequest(request, config)
    expect(loggedEvents()[0]).toMatchObject({
      reason: 'operation_not_allowed',
      claimedOperation: 'Users',
    })
  })

  it('answers 502 in GraphQL shape when the upstream is unreachable', async () => {
    fetchMock.mockRejectedValue(new TypeError('fetch failed'))
    const response = await proxyGraphqlRequest(appRequest(), config)
    expect(response.status).toBe(502)
    expect(await errorMessage(response)).toMatch(/could not reach/i)
  })

  it('reports how long it waited in Server-Timing when the upstream fails', async () => {
    fetchMock.mockRejectedValue(new DOMException('timed out', 'TimeoutError'))
    const response = await proxyGraphqlRequest(appRequest(), config)
    expect(response.status).toBe(502)
    expect(response.headers.get('server-timing')).toMatch(/^upstream;dur=\d+$/)
  })

  it('refuses to follow upstream redirects', async () => {
    await proxyGraphqlRequest(appRequest(), config)
    expect(fetchMock.mock.lastCall?.[1]?.redirect).toBe('error')
  })

  it('reports an upstream timeout distinctly', async () => {
    fetchMock.mockRejectedValue(new DOMException('timed out', 'TimeoutError'))
    const response = await proxyGraphqlRequest(appRequest(), config)
    expect(response.status).toBe(502)
    expect(await errorMessage(response)).toMatch(/did not respond in time/i)
  })

  it('passes a signal that aborts when the browser disconnects', async () => {
    const controller = new AbortController()
    await proxyGraphqlRequest(appRequest(undefined, { signal: controller.signal }), config)
    const signal = fetchMock.mock.lastCall?.[1]?.signal
    expect(signal?.aborted).toBe(false)
    controller.abort()
    expect(signal?.aborted).toBe(true)
  })

  it('does not report a client disconnect as an upstream failure', async () => {
    const controller = new AbortController()
    fetchMock.mockImplementation(() => {
      controller.abort()
      return Promise.reject(new DOMException('aborted', 'AbortError'))
    })
    const response = await proxyGraphqlRequest(
      appRequest(undefined, { signal: controller.signal }),
      config,
    )
    expect(response.status).toBe(499)
    expect(loggedEvents()).toEqual([])
  })

  it('stays quiet when the browser leaves while the reply is still arriving', async () => {
    const controller = new AbortController()
    const body = new ReadableStream<Uint8Array>({
      start(stream) {
        stream.enqueue(new TextEncoder().encode('{"data":'))
      },
      pull(stream) {
        // What undici does to the reply once the combined signal aborts.
        controller.abort()
        stream.error(new DOMException('aborted', 'AbortError'))
      },
    })
    fetchMock.mockResolvedValue(
      new Response(body, { headers: { 'content-type': 'application/json' } }),
    )
    const response = await proxyGraphqlRequest(
      appRequest(undefined, { signal: controller.signal }),
      config,
    )
    expect(response.status).toBe(499)
    expect(loggedEvents()).toEqual([])
  })

  it('answers 502 when the upstream returns something other than JSON', async () => {
    fetchMock.mockResolvedValue(
      new Response('<html>Bad Gateway</html>', {
        status: 503,
        headers: { 'content-type': 'text/html' },
      }),
    )
    const response = await proxyGraphqlRequest(appRequest(), config)
    expect(response.status).toBe(502)
    expect(await errorMessage(response)).toMatch(/HTTP 503/)
  })

  it.each(['application/jsonp', 'text/json-ish', 'application/json-seq'])(
    'answers 502 for an upstream %s reply, which merely mentions json',
    async (contentType) => {
      fetchMock.mockResolvedValue(
        new Response('{"data":{"users":[]}}', { headers: { 'content-type': contentType } }),
      )
      const response = await proxyGraphqlRequest(appRequest(), config)
      expect(response.status).toBe(502)
      expect(loggedEvents()[0]).toMatchObject({
        event: 'upstream_unexpected_response',
        contentType,
      })
    },
  )

  it('accepts an upstream JSON content type in any letter case', async () => {
    fetchMock.mockResolvedValue(
      new Response('{"data":{"users":[]}}', {
        headers: { 'content-type': 'Application/JSON; charset=utf-8' },
      }),
    )
    const response = await proxyGraphqlRequest(appRequest(), config)
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ data: { users: [] } })
  })

  it.each([204, 205, 304])(
    'answers 502 for a bodiless upstream %i even when it claims JSON',
    async (status) => {
      fetchMock.mockResolvedValue(
        new Response(null, { status, headers: { 'content-type': 'application/json' } }),
      )
      const response = await proxyGraphqlRequest(appRequest(), config)
      expect(response.status).toBe(502)
      expect(await errorMessage(response)).toMatch(`HTTP ${String(status)}`)
      expect(loggedEvents()[0]).toMatchObject({ event: 'upstream_unexpected_response', status })
    },
  )

  it('answers 502 instead of relaying an oversized upstream reply', async () => {
    const huge = JSON.stringify({ data: { users: [] }, pad: 'x'.repeat(4 * 1024 * 1024) })
    fetchMock.mockResolvedValue(
      new Response(huge, { headers: { 'content-type': 'application/json' } }),
    )
    const response = await proxyGraphqlRequest(appRequest(), config)
    expect(response.status).toBe(502)
    expect(await errorMessage(response)).toMatch(/too large/i)
    expect(loggedEvents()[0]).toMatchObject({
      level: 'error',
      event: 'upstream_response_too_large',
      operation: 'Users',
      status: 200,
    })
  })

  it('relays an upstream reply with a stray invalid byte as text() would', async () => {
    const bytes = new Uint8Array([...new TextEncoder().encode('{"data":{"users":[]}}'), 0xff])
    fetchMock.mockResolvedValue(
      new Response(bytes, { headers: { 'content-type': 'application/json' } }),
    )
    const response = await proxyGraphqlRequest(appRequest(), config)
    expect(response.status).toBe(200)
    expect(await response.text()).toBe('{"data":{"users":[]}}\uFFFD')
    expect(loggedEvents()).toEqual([])
  })

  it('logs why a request was rejected', async () => {
    const request = appRequest(undefined, { headers: { origin: 'https://evil.example' } })
    await proxyGraphqlRequest(request, config)
    expect(loggedEvents()).toHaveLength(1)
    expect(loggedEvents()[0]).toMatchObject({
      level: 'warn',
      event: 'request_rejected',
      reason: 'cross_origin',
      status: 403,
    })
  })

  it('logs the Origin and Host a cross-origin refusal compared', async () => {
    const request = appRequest(undefined, { headers: { origin: 'https://evil.example' } })
    await proxyGraphqlRequest(request, config)
    expect(loggedEvents()[0]).toMatchObject({
      reason: 'cross_origin',
      origin: 'https://evil.example',
      host: 'taskflow.example',
    })
  })

  it('caps a caller-supplied Origin in the logs', async () => {
    const origin = `https://${'a'.repeat(1_000)}.example`
    await proxyGraphqlRequest(appRequest(undefined, { headers: { origin } }), config)
    expect(loggedEvents()[0]?.origin).toBe(origin.slice(0, 256))
  })

  it('tags log lines with the Vercel request id', async () => {
    fetchMock.mockRejectedValue(new TypeError('fetch failed'))
    await proxyGraphqlRequest(
      appRequest(undefined, { headers: { 'x-vercel-id': 'fra1::abc-123' } }),
      config,
    )
    expect(loggedEvents()[0]).toMatchObject({
      event: 'upstream_failed',
      requestId: 'fra1::abc-123',
    })
  })

  it('caps a request id the caller could have sent itself', async () => {
    const requestId = 'x'.repeat(500)
    await proxyGraphqlRequest(appRequest('{', { headers: { 'x-vercel-id': requestId } }), config)
    expect(loggedEvents()[0]?.requestId).toBe('x'.repeat(128))
  })

  it('leaves the request id out when there is none', async () => {
    await proxyGraphqlRequest(appRequest('{'), config)
    expect(loggedEvents()[0]).not.toHaveProperty('requestId')
  })

  it('logs a misconfigured server as an error', async () => {
    await proxyGraphqlRequest(appRequest(), { ...config, apiToken: undefined })
    expect(errorSpy).toHaveBeenCalledTimes(1)
    expect(loggedEvents()[0]).toMatchObject({
      level: 'error',
      reason: 'missing_config',
      status: 500,
    })
  })

  it('logs upstream failures with their cause and duration', async () => {
    fetchMock.mockRejectedValue(new TypeError('fetch failed'))
    await proxyGraphqlRequest(appRequest(), config)
    expect(loggedEvents()).toHaveLength(1)
    expect(loggedEvents()[0]).toMatchObject({
      level: 'error',
      event: 'upstream_failed',
      operation: 'Users',
      timedOut: false,
      durationMs: expect.any(Number) as unknown,
      error: { name: 'TypeError', message: 'fetch failed' },
    })
  })

  it('logs a non-JSON upstream response with its status', async () => {
    fetchMock.mockResolvedValue(new Response('<html></html>', { status: 503 }))
    await proxyGraphqlRequest(appRequest(), config)
    expect(loggedEvents()[0]).toMatchObject({
      event: 'upstream_unexpected_response',
      operation: 'Users',
      status: 503,
    })
  })

  it.each([401, 403, 429, 500])('logs an upstream %i reply it relays', async (status) => {
    fetchMock.mockResolvedValue(Response.json({ errors: [{ message: 'nope' }] }, { status }))
    const response = await proxyGraphqlRequest(appRequest(), config)
    expect(response.status).toBe(status)
    expect(loggedEvents()).toHaveLength(1)
    expect(loggedEvents()[0]).toMatchObject({
      level: 'error',
      event: 'upstream_error_status',
      operation: 'Users',
      status,
    })
  })

  it.each([429, 503])('relays the Retry-After of an upstream %i', async (status) => {
    fetchMock.mockResolvedValue(
      Response.json(
        { errors: [{ message: 'slow down' }] },
        {
          status,
          headers: { 'retry-after': '30' },
        },
      ),
    )
    const response = await proxyGraphqlRequest(appRequest(), config)
    expect(response.status).toBe(status)
    expect(response.headers.get('retry-after')).toBe('30')
  })

  it('drops a Retry-After that comes with a successful reply', async () => {
    fetchMock.mockResolvedValue(
      Response.json({ data: { users: [] } }, { headers: { 'retry-after': '30' } }),
    )
    const response = await proxyGraphqlRequest(appRequest(), config)
    expect(response.headers.get('retry-after')).toBeNull()
  })

  it('does not log ordinary GraphQL validation errors', async () => {
    fetchMock.mockResolvedValue(Response.json({ errors: [{ message: 'bad' }] }, { status: 400 }))
    await proxyGraphqlRequest(appRequest(), config)
    expect(loggedEvents()).toEqual([])
  })

  it('never writes the API token to the logs', async () => {
    fetchMock.mockRejectedValue(new TypeError('fetch failed'))
    await proxyGraphqlRequest(appRequest(), config)
    await proxyGraphqlRequest(appRequest('{'), config)
    const output = JSON.stringify(loggedEvents())
    expect(output).not.toContain('secret-token')
  })

  it('forwards the variables of an allowed mutation unchanged', async () => {
    const variables = { input: { id: 'task-1' } }
    await proxyGraphqlRequest(appRequest({ query: print(DeleteTaskDocument), variables }), config)
    const forwarded = fetchMock.mock.lastCall?.[1]?.body
    expect(typeof forwarded).toBe('string')
    expect(JSON.parse(forwarded as string) as unknown).toEqual({
      query: print(DeleteTaskDocument),
      variables,
      operationName: 'DeleteTask',
    })
  })

  it('relays a graphql-response+json upstream reply as JSON', async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ data: { users: [] } }), {
        headers: { 'content-type': 'application/graphql-response+json; charset=utf-8' },
      }),
    )
    const response = await proxyGraphqlRequest(appRequest(), config)
    expect(response.status).toBe(200)
    expect(response.headers.get('content-type')).toBe('application/json')
    expect(await response.json()).toEqual({ data: { users: [] } })
  })

  it('reports the upstream round trip in Server-Timing', async () => {
    const response = await proxyGraphqlRequest(appRequest(), config)
    expect(response.headers.get('server-timing')).toMatch(/^upstream;dur=\d+$/)
  })

  it('does not pass upstream headers such as cookies on to the browser', async () => {
    fetchMock.mockResolvedValue(
      Response.json({ data: { users: [] } }, { headers: { 'set-cookie': 'session=upstream' } }),
    )
    const response = await proxyGraphqlRequest(appRequest(), config)
    expect(response.headers.get('set-cookie')).toBeNull()
  })

  it('rejects requests without an Origin header', async () => {
    const request = new Request('https://taskflow.example/graphql', {
      method: 'POST',
      headers: { host: 'taskflow.example', 'content-type': 'application/json' },
      body: JSON.stringify({ query: usersQuery }),
    })
    expect((await proxyGraphqlRequest(request, config)).status).toBe(403)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it.each([
    ['an empty body', ''],
    ['a body that is not an object', '[]'],
    ['a query that is not a string', JSON.stringify({ query: 1 })],
  ])('answers 400 without calling upstream for %s', async (_label, body) => {
    const response = await proxyGraphqlRequest(appRequest(body), config)
    expect(response.status).toBe(400)
    expect(await errorMessage(response)).toMatch(/expected a json body/i)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  describe('mutation rate limit', () => {
    const deleteTask = {
      query: print(DeleteTaskDocument),
      variables: { input: { id: 'task-1' } },
    }

    it('answers 429 with Retry-After once a client is over the limit', async () => {
      const limited = {
        ...config,
        mutationRateLimiter: createFixedWindowLimiter({ limit: 1, windowMs: 60_000 }),
      }
      expect((await proxyGraphqlRequest(appRequest(deleteTask), limited)).status).toBe(200)

      const response = await proxyGraphqlRequest(appRequest(deleteTask), limited)

      expect(response.status).toBe(429)
      expect(response.headers.get('retry-after')).toBe('60')
      expect(await errorMessage(response)).toMatch(/too many changes/i)
      expect(fetchMock).toHaveBeenCalledTimes(1)
    })

    it('logs which mutation hit the limit', async () => {
      const limited = {
        ...config,
        mutationRateLimiter: createFixedWindowLimiter({ limit: 1, windowMs: 60_000 }),
      }
      await proxyGraphqlRequest(appRequest(deleteTask), limited)
      await proxyGraphqlRequest(appRequest(deleteTask), limited)
      expect(loggedEvents()).toHaveLength(1)
      expect(loggedEvents()[0]).toMatchObject({
        level: 'warn',
        event: 'request_rejected',
        reason: 'rate_limited',
        status: 429,
        operation: 'DeleteTask',
      })
    })

    it('logs a client that keeps retrying only once per window', async () => {
      const limited = {
        ...config,
        mutationRateLimiter: createFixedWindowLimiter({ limit: 1, windowMs: 60_000 }),
      }
      await proxyGraphqlRequest(appRequest(deleteTask), limited)
      await proxyGraphqlRequest(appRequest(deleteTask), limited)
      const repeated = await proxyGraphqlRequest(appRequest(deleteTask), limited)

      expect(repeated.status).toBe(429)
      expect(repeated.headers.get('retry-after')).toBe('60')
      expect(loggedEvents()).toHaveLength(1)
    })

    it('counts each client address separately', async () => {
      const limited = {
        ...config,
        mutationRateLimiter: createFixedWindowLimiter({ limit: 1, windowMs: 60_000 }),
      }
      const from = (ip: string) => appRequest(deleteTask, { headers: { 'x-forwarded-for': ip } })
      expect((await proxyGraphqlRequest(from('203.0.113.1'), limited)).status).toBe(200)
      expect((await proxyGraphqlRequest(from('203.0.113.1'), limited)).status).toBe(429)
      expect((await proxyGraphqlRequest(from('203.0.113.2'), limited)).status).toBe(200)
    })

    it('never counts queries', async () => {
      const consume = vi.fn<RateLimiter['consume']>(() => ({
        allowed: false,
        retryAfterSeconds: 1,
      }))
      const response = await proxyGraphqlRequest(appRequest(), {
        ...config,
        mutationRateLimiter: { consume },
      })
      expect(response.status).toBe(200)
      expect(consume).not.toHaveBeenCalled()
    })

    it('does not count requests the allowlist already refused', async () => {
      const consume = vi.fn<RateLimiter['consume']>(() => ({
        allowed: true,
        retryAfterSeconds: 0,
      }))
      const request = appRequest({ query: 'mutation { deleteAll }' })
      await proxyGraphqlRequest(request, { ...config, mutationRateLimiter: { consume } })
      expect(consume).not.toHaveBeenCalled()
    })
  })
})
