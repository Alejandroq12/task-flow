// @vitest-environment node
import { print } from 'graphql'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { UsersDocument } from '../../src/graphql/generated/graphql.js'
import { proxyGraphqlRequest, type GraphqlProxyConfig } from './proxy.js'

const config: GraphqlProxyConfig = {
  apiUrl: 'https://api.example/graphql',
  apiToken: 'secret-token',
}
const usersQuery = print(UsersDocument)

function appRequest(
  body: unknown = { query: usersQuery },
  { headers = {}, method = 'POST' }: { headers?: Record<string, string>; method?: string } = {},
) {
  return new Request('https://taskflow.example/graphql', {
    method,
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
  // Upstream failures are logged on purpose; keep the test output clean.
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
  fetchMock.mockResolvedValue(Response.json({ data: { users: [] } }))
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
    expect(JSON.parse(forwarded as string) as unknown).toEqual({ query: usersQuery })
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

  it('rejects malformed bodies', async () => {
    expect((await proxyGraphqlRequest(appRequest('{'), config)).status).toBe(400)
  })

  it('rejects operations the app does not send', async () => {
    const request = appRequest({ query: '{ __schema { types { name } } }' })
    expect((await proxyGraphqlRequest(request, config)).status).toBe(403)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('answers 502 in GraphQL shape when the upstream is unreachable', async () => {
    fetchMock.mockRejectedValue(new TypeError('fetch failed'))
    const response = await proxyGraphqlRequest(appRequest(), config)
    expect(response.status).toBe(502)
    expect(await errorMessage(response)).toMatch(/could not reach/i)
  })

  it('reports an upstream timeout distinctly', async () => {
    fetchMock.mockRejectedValue(new DOMException('timed out', 'TimeoutError'))
    const response = await proxyGraphqlRequest(appRequest(), config)
    expect(response.status).toBe(502)
    expect(await errorMessage(response)).toMatch(/did not respond in time/i)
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
})
