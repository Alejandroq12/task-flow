import { describe, expect, it } from 'vitest'
import {
  sortTasks,
  TASK_SORT_LABELS,
  TASK_SORTS,
  type SortableTask,
} from '@/features/tasks/sort-tasks'

const task = (overrides: Partial<SortableTask> & { name: string }): SortableTask => ({
  dueDate: '2026-08-10T12:00:00.000Z',
  pointEstimate: 'ONE',
  createdAt: '2026-08-01T10:00:00.000Z',
  ...overrides,
})

const names = (tasks: SortableTask[]) => tasks.map((item) => item.name)

describe('sortTasks', () => {
  it('returns the very same array when no sort is chosen', () => {
    const tasks = [task({ name: 'B' }), task({ name: 'A' })]
    expect(sortTasks(tasks, null)).toBe(tasks)
  })

  it('does not mutate its input', () => {
    const tasks = [task({ name: 'B' }), task({ name: 'A' })]
    const sorted = sortTasks(tasks, 'name')
    expect(sorted).not.toBe(tasks)
    expect(names(tasks)).toEqual(['B', 'A'])
  })

  it('puts the earliest due date first', () => {
    const tasks = [
      task({ name: 'Late', dueDate: '2026-09-01T12:00:00.000Z' }),
      task({ name: 'Soon', dueDate: '2026-08-02T12:00:00.000Z' }),
      task({ name: 'Mid', dueDate: '2026-08-15T12:00:00.000Z' }),
    ]
    expect(names(sortTasks(tasks, 'due'))).toEqual(['Soon', 'Mid', 'Late'])
  })

  it('sorts unparseable due dates after real ones', () => {
    const tasks = [
      task({ name: 'Broken', dueDate: 'not a date' }),
      task({ name: 'Real', dueDate: '2026-08-02T12:00:00.000Z' }),
      task({ name: 'Also broken', dueDate: '' }),
    ]
    expect(names(sortTasks(tasks, 'due'))).toEqual(['Real', 'Broken', 'Also broken'])
  })

  it('sorts names alphabetically, ignoring case and reading numbers naturally', () => {
    const tasks = [
      task({ name: 'task 10' }),
      task({ name: 'Beta' }),
      task({ name: 'alpha' }),
      task({ name: 'Task 2' }),
    ]
    expect(names(sortTasks(tasks, 'name'))).toEqual(['alpha', 'Beta', 'Task 2', 'task 10'])
  })

  it('puts the biggest estimate first', () => {
    const tasks = [
      task({ name: 'Two', pointEstimate: 'TWO' }),
      task({ name: 'Zero', pointEstimate: 'ZERO' }),
      task({ name: 'Eight', pointEstimate: 'EIGHT' }),
    ]
    expect(names(sortTasks(tasks, 'points'))).toEqual(['Eight', 'Two', 'Zero'])
  })

  it('puts the most recently created task first', () => {
    const tasks = [
      task({ name: 'Old', createdAt: '2026-01-01T00:00:00.000Z' }),
      task({ name: 'New', createdAt: '2026-08-01T00:00:00.000Z' }),
      task({ name: 'Middle', createdAt: '2026-04-01T00:00:00.000Z' }),
    ]
    expect(names(sortTasks(tasks, 'newest'))).toEqual(['New', 'Middle', 'Old'])
  })

  it('sorts unparseable creation dates after real ones when newest is first', () => {
    const tasks = [
      task({ name: 'Broken', createdAt: 'not a date' }),
      task({ name: 'Old', createdAt: '2026-01-01T00:00:00.000Z' }),
      task({ name: 'New', createdAt: '2026-08-01T00:00:00.000Z' }),
    ]
    expect(names(sortTasks(tasks, 'newest'))).toEqual(['New', 'Old', 'Broken'])
  })

  it('keeps tied tasks in their incoming order', () => {
    const tasks = [
      task({ name: 'First', pointEstimate: 'FOUR' }),
      task({ name: 'Second', pointEstimate: 'FOUR' }),
      task({ name: 'Third', pointEstimate: 'FOUR' }),
    ]
    expect(names(sortTasks(tasks, 'points'))).toEqual(['First', 'Second', 'Third'])
  })

  it('keeps extra task fields on the sorted items', () => {
    const tasks = [
      { ...task({ name: 'B' }), id: 'b' },
      { ...task({ name: 'A' }), id: 'a' },
    ]
    expect(sortTasks(tasks, 'name').map((item) => item.id)).toEqual(['a', 'b'])
  })

  it('handles an empty list', () => {
    expect(sortTasks([], 'due')).toEqual([])
  })
})

describe('TASK_SORT_LABELS', () => {
  it('labels every sort order distinctly', () => {
    const labels = TASK_SORTS.map((sort) => TASK_SORT_LABELS[sort])
    expect(new Set(labels).size).toBe(TASK_SORTS.length)
  })
})
