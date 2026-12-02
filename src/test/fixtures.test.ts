import { beforeEach, describe, expect, it, vi } from 'vitest'
import { graphqlClient } from '@/lib/graphql-client'
import { ProfileDocument } from '@/lib/profile'
import { DeleteTaskDocument, TasksDocument, UsersDocument } from '@/features/tasks/queries'
import {
  answerRequest,
  holdRequest,
  makeFixtureProfile,
  makeFixtureTasks,
  makeFixtureUsers,
  mockApiResponses,
  requestVariables,
  tasksRequestMock,
} from '@/test/fixtures'

vi.mock('@/lib/graphql-client', () => ({
  graphqlClient: { request: vi.fn() },
}))

beforeEach(() => {
  tasksRequestMock().mockReset()
})

describe('makeFixtureTasks', () => {
  it('returns a fresh copy on every call', () => {
    const [first] = makeFixtureTasks()
    if (first) first.name = 'Changed'
    expect(makeFixtureTasks().map((task) => task.name)).toEqual([
      'Slack',
      'Twitter',
      'Samsung',
      'Tesla',
    ])
  })

  it('applies changes to the tasks they name and leaves the rest alone', () => {
    // Due dates are read from the clock; freeze it so two calls agree.
    vi.useFakeTimers({ toFake: ['Date'] })
    const tasks = makeFixtureTasks({ Twitter: { status: 'CANCELLED' }, Tesla: { tags: [] } })
    const byName = new Map(tasks.map((task) => [task.name, task]))
    expect(byName.get('Twitter')?.status).toBe('CANCELLED')
    expect(byName.get('Tesla')?.tags).toEqual([])
    expect(byName.get('Slack')).toEqual(makeFixtureTasks()[0])
    expect(tasks.map((task) => task.id)).toEqual(['task-1', 'task-2', 'task-3', 'task-4'])
  })

  it('dates tasks relative to today', () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-08-06T12:00:00Z'))
    try {
      const dueDates = makeFixtureTasks().map((task) => task.dueDate.slice(0, 10))
      expect(dueDates).toEqual(['2026-08-06', '2026-08-05', '2026-08-11', '2026-08-09'])
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('makeFixtureProfile', () => {
  it('applies the changes it is given over the defaults', () => {
    const profile = makeFixtureProfile({ avatar: 'https://example.com/me.png' })
    expect(profile).toEqual({ ...makeFixtureProfile(), avatar: 'https://example.com/me.png' })
    expect(makeFixtureProfile().avatar).toBeNull()
  })
})

describe('mockApiResponses', () => {
  it('answers each query with its fixture in the positional call form', async () => {
    mockApiResponses()
    await expect(graphqlClient.request(ProfileDocument)).resolves.toEqual({
      profile: makeFixtureProfile(),
    })
    await expect(graphqlClient.request(UsersDocument)).resolves.toEqual({
      users: makeFixtureUsers(),
    })
  })

  it('answers each query with its fixture in the object call form', async () => {
    const tasks = makeFixtureTasks()
    mockApiResponses({ tasks })
    await expect(graphqlClient.request({ document: ProfileDocument })).resolves.toEqual({
      profile: makeFixtureProfile(),
    })
    await expect(
      graphqlClient.request({ document: TasksDocument, variables: { input: {} } }),
    ).resolves.toEqual({ tasks })
  })

  it('serves the data a test passes instead of the defaults', async () => {
    const tasks = makeFixtureTasks().slice(0, 1)
    mockApiResponses({ tasks, users: [] })
    await expect(graphqlClient.request(TasksDocument, { input: {} })).resolves.toEqual({ tasks })
    await expect(graphqlClient.request(UsersDocument)).resolves.toEqual({ users: [] })
  })

  it('rejects a request it has no fixture for, naming the operation', async () => {
    mockApiResponses()
    await expect(
      graphqlClient.request(DeleteTaskDocument, { input: { id: 'task-1' } }),
    ).rejects.toThrow('mockApiResponses has no answer for the DeleteTask operation')
  })
})

describe('requestVariables', () => {
  it('lists the variables sent with one document, oldest first, in either call form', async () => {
    mockApiResponses()
    await graphqlClient.request({ document: TasksDocument, variables: { input: {} } })
    await graphqlClient.request(UsersDocument)
    await graphqlClient.request(TasksDocument, { input: { status: 'TODO' } })

    expect(requestVariables(TasksDocument)).toEqual([{ input: {} }, { input: { status: 'TODO' } }])
  })

  it('is empty when the document was never requested', () => {
    expect(requestVariables(TasksDocument)).toEqual([])
  })
})

describe('answerRequest', () => {
  it('answers one document from its variables and leaves the rest to the fixtures', async () => {
    mockApiResponses()
    answerRequest(DeleteTaskDocument, ({ input }) => ({ deleteTask: { id: input.id } }))

    await expect(
      graphqlClient.request(DeleteTaskDocument, { input: { id: 'task-3' } }),
    ).resolves.toEqual({ deleteTask: { id: 'task-3' } })
    await expect(graphqlClient.request(UsersDocument)).resolves.toEqual({
      users: makeFixtureUsers(),
    })
  })

  it('reads the variables of an object-form call', async () => {
    mockApiResponses()
    answerRequest(TasksDocument, ({ input }) => ({
      tasks: makeFixtureTasks().filter((task) => task.status === input.status),
    }))

    const result = await graphqlClient.request({
      document: TasksDocument,
      variables: { input: { status: 'TODO' } },
    })
    expect(result.tasks.map((task) => task.name)).toEqual(['Twitter'])
  })

  it('rejects the request when the answer throws', async () => {
    mockApiResponses()
    answerRequest(DeleteTaskDocument, () => {
      throw new Error('Task not found')
    })

    await expect(
      graphqlClient.request(DeleteTaskDocument, { input: { id: 'task-404' } }),
    ).rejects.toThrow('Task not found')
  })

  it('stacks: a later call adds its document and keeps the earlier answers', async () => {
    const tasks = makeFixtureTasks().slice(0, 2)
    mockApiResponses({ tasks })
    answerRequest(UsersDocument, () => ({ users: [] }))
    answerRequest(DeleteTaskDocument, ({ input }) => ({ deleteTask: { id: input.id } }))

    await expect(
      graphqlClient.request(DeleteTaskDocument, { input: { id: 'task-2' } }),
    ).resolves.toEqual({ deleteTask: { id: 'task-2' } })
    await expect(graphqlClient.request(UsersDocument)).resolves.toEqual({ users: [] })
    await expect(graphqlClient.request(TasksDocument, { input: {} })).resolves.toEqual({ tasks })
    expect(requestVariables(DeleteTaskDocument)).toEqual([{ input: { id: 'task-2' } }])
  })

  it('rejects other requests, naming them, when nothing was set up before', async () => {
    answerRequest(DeleteTaskDocument, ({ input }) => ({ deleteTask: { id: input.id } }))

    await expect(graphqlClient.request(UsersDocument)).rejects.toThrow(
      'Nothing answers the Users operation',
    )
  })
})

describe('holdRequest', () => {
  it('keeps a request waiting until the test resolves it', async () => {
    mockApiResponses()
    const held = holdRequest(DeleteTaskDocument)
    const settled = vi.fn()

    void graphqlClient.request(DeleteTaskDocument, { input: { id: 'task-1' } }).then(settled)
    await vi.waitFor(() => {
      expect(held.pending).toBe(1)
    })
    expect(settled).not.toHaveBeenCalled()

    held.resolve({ deleteTask: { id: 'task-1' } })
    await vi.waitFor(() => {
      expect(settled).toHaveBeenCalledExactlyOnceWith({ deleteTask: { id: 'task-1' } })
    })
    expect(held.pending).toBe(0)
  })

  it('rejects every waiting request with the error given', async () => {
    mockApiResponses()
    const held = holdRequest(DeleteTaskDocument)
    const first = graphqlClient.request(DeleteTaskDocument, { input: { id: 'task-1' } })
    const second = graphqlClient.request(DeleteTaskDocument, { input: { id: 'task-2' } })
    await vi.waitFor(() => {
      expect(held.pending).toBe(2)
    })

    held.reject(new Error('Server down'))

    await Promise.all([
      expect(first).rejects.toThrow('Server down'),
      expect(second).rejects.toThrow('Server down'),
    ])
    expect(held.pending).toBe(0)
  })

  it('leaves other requests to the fixtures', async () => {
    mockApiResponses()
    holdRequest(DeleteTaskDocument)
    await expect(graphqlClient.request(UsersDocument)).resolves.toEqual({
      users: makeFixtureUsers(),
    })
  })

  it('throws when nothing is waiting, naming the operation', () => {
    mockApiResponses()
    const held = holdRequest(DeleteTaskDocument)
    expect(() => {
      held.resolve({ deleteTask: { id: 'task-1' } })
    }).toThrow('No request for the DeleteTask operation is waiting to be answered')
  })
})
