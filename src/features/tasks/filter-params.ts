import {
  dueDateToIso,
  POINT_ESTIMATES,
  STATUS_COLUMNS,
  TASK_TAGS,
} from '@/features/tasks/task-display'
import type { FilterTaskInput, PointEstimate, Status, TaskTag } from '@/graphql/generated/graphql'

export const FILTER_PARAM_KEYS = ['q', 'status', 'estimate', 'tags', 'due', 'owner'] as const

const STATUSES = new Set<string>(STATUS_COLUMNS.map((column) => column.status))
const ESTIMATES = new Set<string>(POINT_ESTIMATES)
const TAGS = new Set<string>(TASK_TAGS)
const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/

const isStatus = (value: string): value is Status => STATUSES.has(value)
const isPointEstimate = (value: string): value is PointEstimate => ESTIMATES.has(value)
const isTaskTag = (value: string): value is TaskTag => TAGS.has(value)

export function parseDueParam(params: URLSearchParams): string | null {
  const due = params.get('due')
  if (due === null || !DAY_PATTERN.test(due)) return null
  const date = new Date(`${due}T12:00:00Z`)
  if (Number.isNaN(date.getTime())) return null
  return date.toISOString().slice(0, 10) === due ? due : null
}

export function filterInputFromParams(params: URLSearchParams): FilterTaskInput {
  const input: FilterTaskInput = {}
  const q = params.get('q')
  if (q !== null && q.trim() !== '') input.name = q.trim()
  const status = params.get('status')
  if (status !== null && isStatus(status)) input.status = status
  const estimate = params.get('estimate')
  if (estimate !== null && isPointEstimate(estimate)) input.pointEstimate = estimate
  const tags = params.get('tags')?.split(',').filter(isTaskTag)
  if (tags !== undefined && tags.length > 0) input.tags = tags
  const due = parseDueParam(params)
  if (due !== null) input.dueDate = dueDateToIso(due)
  const owner = params.get('owner')
  if (owner !== null && owner !== '') input.ownerId = owner
  return input
}

export function hasActiveFilters(params: URLSearchParams): boolean {
  return FILTER_PARAM_KEYS.some((key) => {
    const value = params.get(key)
    return value !== null && value !== ''
  })
}
