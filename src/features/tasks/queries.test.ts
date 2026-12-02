import { describe, expect, it } from 'vitest'
import { taskKeys, tasksQueryOptions } from '@/features/tasks/queries'
import { makeFixtureTasks } from '@/test/fixtures'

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

  it('keeps only tasks created by the owner, which the API ignores', () => {
    const selected = tasksQueryOptions({ ownerId: 'user-1' }).select?.({
      tasks: makeFixtureTasks(),
    })
    expect(selected?.map((task) => task.id)).toEqual(['task-1', 'task-3'])
  })
})
