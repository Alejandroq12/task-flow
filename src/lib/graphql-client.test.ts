import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { print } from 'graphql'
import { ClientError } from 'graphql-request'
import { DeleteTaskDocument, UsersDocument } from '@/graphql/generated/graphql'
import { graphqlClient } from '@/lib/graphql-client'

// The proxy behind /graphql only forwards exact application/json POSTs of the
// app's own documents; these tests pin the client side of that contract.
const fetchMock = vi.fn<typeof fetch>()

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  vi.unstubAllGlobals()
  fetchMock.mockReset()
})

/** The URL, headers and parsed JSON body of the last request the client sent. */
function lastRequest() {
  const [url, init] = fetchMock.mock.lastCall ?? []
  return {
    url: url instanceof Request ? url.url : url?.toString(),
    method: init?.method,
    headers: new Headers(init?.headers),
    body: JSON.parse(typeof init?.body === 'string' ? init.body : 'null') as Record<
      string,
      unknown
    >,
  }
}

describe('graphqlClient', () => {
  it('posts a query to the same-origin /graphql proxy as JSON', async () => {
    fetchMock.mockResolvedValue(Response.json({ data: { users: [] } }))

    await expect(graphqlClient.request(UsersDocument)).resolves.toEqual({ users: [] })

    const request = lastRequest()
    expect(request.url).toBe(`${window.location.origin}/graphql`)
    expect(request.method).toBe('POST')
    expect(request.headers.get('content-type')).toBe('application/json')
    expect(request.body).toMatchObject({ query: print(UsersDocument), operationName: 'Users' })
  })

  it('never sends a token from the browser', async () => {
    fetchMock.mockResolvedValue(Response.json({ data: { users: [] } }))

    await graphqlClient.request(UsersDocument)

    expect(lastRequest().headers.get('authorization')).toBeNull()
  })

  it('sends mutation variables in the body', async () => {
    fetchMock.mockResolvedValue(Response.json({ data: { deleteTask: { id: 'task-1' } } }))
    const variables = { input: { id: 'task-1' } }

    await graphqlClient.request(DeleteTaskDocument, variables)

    expect(lastRequest().body).toMatchObject({ operationName: 'DeleteTask', variables })
  })

  it('surfaces a GraphQL-shaped proxy refusal with its status and headers', async () => {
    fetchMock.mockResolvedValue(
      Response.json(
        { errors: [{ message: 'Too many changes in a short time.' }] },
        { status: 429, headers: { 'retry-after': '42' } },
      ),
    )

    const error = await graphqlClient
      .request(DeleteTaskDocument, { input: { id: 'task-1' } })
      .catch((reason: unknown) => reason)

    expect(error).toBeInstanceOf(ClientError)
    const { response } = error as ClientError
    expect(response.status).toBe(429)
    expect(response.errors?.[0]?.message).toBe('Too many changes in a short time.')
    expect(response.headers.get('retry-after')).toBe('42')
  })
})
