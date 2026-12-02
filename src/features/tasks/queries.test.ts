import { describe, expect, it } from 'vitest'
import { ClientError } from 'graphql-request'
import {
  loadErrorHint,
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
})
