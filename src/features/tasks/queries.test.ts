import { describe, expect, it } from 'vitest'
import { ClientError } from 'graphql-request'
import {
  loadErrorHint,
  patchCachedTask,
  taskKeys,
  tasksQueryOptions,
  updateCachedTasks,
} from '@/features/tasks/queries'
import { makeFixtureTasks } from '@/test/fixtures'
import { createTestQueryClient } from '@/test/query'
import type { TasksQuery } from '@/graphql/generated/graphql'

describe('taskKeys', () => {
  it('nests every list key under the key mutations invalidate', () => {
    const key = taskKeys.list({ name: 'slack' })
    expect(key.slice(0, taskKeys.all.length)).toEqual(taskKeys.all)
  })
})

describe('tasksQueryOptions', () => {
  it('uses the list key for its input', () => {
    expect(tasksQueryOptions({ status: 'TODO' }).queryKey).toEqual(
      taskKeys.list({ status: 'TODO' }),
    )
  })

  it('returns every task when no owner is set', () => {
    const tasks = makeFixtureTasks()
    expect(tasksQueryOptions({}).select?.({ tasks })).toEqual(tasks)
  })

  it('treats a null owner like no owner', () => {
    const tasks = makeFixtureTasks()
    expect(tasksQueryOptions({ ownerId: null }).select?.({ tasks })).toEqual(tasks)
  })

  it('keeps only tasks created by the owner, which the API ignores', () => {
    const selected = tasksQueryOptions({ ownerId: 'user-1' }).select?.({
      tasks: makeFixtureTasks(),
    })
    expect(selected?.map((task) => task.id)).toEqual(['task-1', 'task-3'])
  })
})

describe('updateCachedTasks', () => {
  it('updates every cached task list', () => {
    const queryClient = createTestQueryClient()
    queryClient.setQueryData<TasksQuery>(taskKeys.list({}), { tasks: makeFixtureTasks() })
    queryClient.setQueryData<TasksQuery>(taskKeys.list({ status: 'TODO' }), {
      tasks: makeFixtureTasks().filter((task) => task.status === 'TODO'),
    })

    updateCachedTasks(queryClient, (tasks) => tasks.filter((task) => task.id !== 'task-2'))

    expect(
      queryClient.getQueryData<TasksQuery>(taskKeys.list({}))?.tasks.map((task) => task.id),
    ).toEqual(['task-1', 'task-3', 'task-4'])
    expect(queryClient.getQueryData<TasksQuery>(taskKeys.list({ status: 'TODO' }))).toEqual({
      tasks: [],
    })
  })

  it('leaves lists that have not loaded yet and other queries alone', () => {
    const queryClient = createTestQueryClient()
    queryClient.setQueryData(['users'], { users: [] })
    void queryClient.prefetchQuery({
      queryKey: taskKeys.list({ name: 'pending' }),
      queryFn: () => new Promise<TasksQuery>(() => undefined),
    })

    updateCachedTasks(queryClient, () => [])

    expect(queryClient.getQueryData(taskKeys.list({ name: 'pending' }))).toBeUndefined()
    expect(queryClient.getQueryData(['users'])).toEqual({ users: [] })
  })
})

describe('patchCachedTask', () => {
  const cachedTask = (queryClient: ReturnType<typeof createTestQueryClient>, id: string) =>
    queryClient.getQueryData<TasksQuery>(taskKeys.list({}))?.tasks.find((task) => task.id === id)

  it('merges the fields into the task in every cached list', () => {
    const queryClient = createTestQueryClient()
    queryClient.setQueryData<TasksQuery>(taskKeys.list({}), { tasks: makeFixtureTasks() })
    queryClient.setQueryData<TasksQuery>(taskKeys.list({ status: 'BACKLOG' }), {
      tasks: makeFixtureTasks().filter((task) => task.status === 'BACKLOG'),
    })

    patchCachedTask(queryClient, 'task-1', { name: 'Slack v2', status: 'DONE' })

    expect(cachedTask(queryClient, 'task-1')).toMatchObject({
      name: 'Slack v2',
      status: 'DONE',
      pointEstimate: 'FOUR',
    })
    expect(
      queryClient.getQueryData<TasksQuery>(taskKeys.list({ status: 'BACKLOG' }))?.tasks[0]?.name,
    ).toBe('Slack v2')
    expect(cachedTask(queryClient, 'task-2')?.name).toBe('Twitter')
  })

  it('returns the replaced values, which undo the change when patched back', () => {
    const queryClient = createTestQueryClient()
    const tasks = makeFixtureTasks()
    queryClient.setQueryData<TasksQuery>(taskKeys.list({}), { tasks })

    const replaced = patchCachedTask(queryClient, 'task-1', { name: 'Slack v2', assignee: null })
    expect(replaced).toEqual({
      name: 'Slack',
      assignee: { id: 'user-1', fullName: 'Jane Doe', avatar: null },
    })

    patchCachedTask(queryClient, 'task-1', replaced)
    expect(cachedTask(queryClient, 'task-1')).toEqual(tasks[0])
  })

  it('returns nothing to undo when no cached list holds the task', () => {
    const queryClient = createTestQueryClient()
    const tasks = makeFixtureTasks()
    queryClient.setQueryData<TasksQuery>(taskKeys.list({}), { tasks })

    expect(patchCachedTask(queryClient, 'task-9', { name: 'Ghost' })).toEqual({})
    expect(queryClient.getQueryData<TasksQuery>(taskKeys.list({}))?.tasks).toEqual(tasks)
  })
})

describe('loadErrorHint', () => {
  it('points at the connection when the request got no answer', () => {
    expect(loadErrorHint(new TypeError('Failed to fetch'))).toBe(
      'Check your connection and try again.',
    )
    expect(loadErrorHint(null)).toBe('Check your connection and try again.')
  })

  it('does not blame the connection when the server answered with an error', () => {
    const error = new ClientError(
      { status: 502, headers: new Headers(), body: '' },
      { query: 'query Tasks { tasks { id } }' },
    )
    expect(loadErrorHint(error)).toBe('The server could not answer. Try again in a moment.')
  })

  it('asks for a reload when the server refuses a query from an outdated tab', () => {
    const error = new ClientError(
      { status: 403, headers: new Headers(), body: '' },
      { query: 'query Tasks { tasks { id } }' },
    )
    expect(loadErrorHint(error)).toBe('The app may be out of date. Reload the page to continue.')
  })
})
