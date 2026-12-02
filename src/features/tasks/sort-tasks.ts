import { POINTS } from '@/features/tasks/task-display'
import type { ApiTask } from '@/features/tasks/types'

/** Orders the task views can be sorted by, as stored in the `sort` URL param. */
export const TASK_SORTS = ['due', 'name', 'points', 'newest'] as const

export type TaskSort = (typeof TASK_SORTS)[number]

/** Option labels for the sort picker; each one says which way it sorts. */
export const TASK_SORT_LABELS: Record<TaskSort, string> = {
  due: 'Due soonest',
  name: 'Name (A–Z)',
  points: 'Most points',
  newest: 'Newest first',
}

/** The fields the sort orders read, so any task-shaped object can be sorted. */
export type SortableTask = Pick<ApiTask, 'name' | 'dueDate' | 'pointEstimate' | 'createdAt'>

// Case- and accent-insensitive, with "Task 2" before "Task 10".
const nameCollator = new Intl.Collator('en', { sensitivity: 'base', numeric: true })

/** Milliseconds since the epoch; unparseable dates sort after every real one. */
const timeOf = (iso: string) => {
  const time = Date.parse(iso)
  return Number.isNaN(time) ? Number.POSITIVE_INFINITY : time
}

// Infinity - Infinity is NaN, which breaks sorting; compare instead of subtracting.
const ascending = (a: number, b: number) => (a < b ? -1 : a > b ? 1 : 0)

const COMPARATORS: Record<TaskSort, (a: SortableTask, b: SortableTask) => number> = {
  due: (a, b) => ascending(timeOf(a.dueDate), timeOf(b.dueDate)),
  name: (a, b) => nameCollator.compare(a.name, b.name),
  points: (a, b) => ascending(POINTS[b.pointEstimate], POINTS[a.pointEstimate]),
  newest: (a, b) => ascending(timeOf(b.createdAt), timeOf(a.createdAt)),
}

/**
 * Returns `tasks` in the requested order without mutating them. The sort is
 * stable, so ties keep their incoming (board) order. With no sort the input
 * array itself is returned, keeping memoised consumers referentially stable.
 */
export function sortTasks<T extends SortableTask>(tasks: T[], sort: TaskSort | null): T[] {
  if (sort === null) return tasks
  return tasks.toSorted(COMPARATORS[sort])
}
