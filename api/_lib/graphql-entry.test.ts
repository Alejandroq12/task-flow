// @vitest-environment node
// Lives in _lib because Vercel deploys every other file under api/ as a function.
import { print } from 'graphql'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DeleteTaskDocument, UsersDocument } from '../../src/graphql/generated/graphql.js'
import { POST } from '../graphql.js'

const fetchMock = vi.fn<typeof fetch>()

/** A same-origin app request from `ip`, as Vercel would hand it to the function. */
function appRequest(body: unknown, ip: string) {
  return new Request('https://taskflow.example/graphql', {
    method: 'POST',
    headers: {
      origin: 'https://taskflow.example',
      host: 'taskflow.example',
      'content-type': 'application/json',
      'x-forwarded-for': ip,
    },
    body: JSON.stringify(body),
  })
}

const usersQuery = { query: print(UsersDocument) }
const deleteTask = { query: print(DeleteTaskDocument), variables: { input: { id: 'task-1' } } }

beforeEach(() => {
  vi.stubEnv('API_URL', 'https://api.example/graphql')
  vi.stubEnv('API_TOKEN', 'env-token')
  vi.stubGlobal('fetch', fetchMock)
  fetchMock.mockImplementation(() => Promise.resolve(Response.json({ data: {} })))
  // Refusals are logged on purpose; keep the test output clean.
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  fetchMock.mockReset()
})

// The function keeps one rate limiter for its whole lifetime, so each test
// below uses its own client address to start from a clean count.
describe('POST /api/graphql', () => {
  it('forwards to API_URL with the API_TOKEN from the environment', async () => {
    const response = await POST(appRequest(usersQuery, '198.51.100.1'))

    expect(response.status).toBe(200)
    const [url, init] = fetchMock.mock.lastCall ?? []
    expect(url).toBe('https://api.example/graphql')
    expect(new Headers(init?.headers).get('authorization')).toBe('Bearer env-token')
  })

  it('reads the environment on every request', async () => {
    vi.stubEnv('API_TOKEN', '')

    const response = await POST(appRequest(usersQuery, '198.51.100.2'))

    expect(response.status).toBe(500)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('allows 30 mutations a minute per client, then answers 429', async () => {
    for (let count = 0; count < 30; count += 1) {
      expect((await POST(appRequest(deleteTask, '198.51.100.3'))).status).toBe(200)
    }

    const limited = await POST(appRequest(deleteTask, '198.51.100.3'))

    expect(limited.status).toBe(429)
    expect(Number(limited.headers.get('retry-after'))).toBeGreaterThan(0)
    expect(fetchMock).toHaveBeenCalledTimes(30)
  })

  it('keeps serving queries and other clients past one client limit', async () => {
    for (let count = 0; count < 31; count += 1) {
      await POST(appRequest(deleteTask, '198.51.100.4'))
    }

    expect((await POST(appRequest(usersQuery, '198.51.100.4'))).status).toBe(200)
    expect((await POST(appRequest(deleteTask, '198.51.100.5'))).status).toBe(200)
  })
})
